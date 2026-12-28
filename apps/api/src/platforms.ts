import { PLATFORMS, type Platform, type SendWhy } from "@10rota/shared";
import { Inject, Injectable } from "@nestjs/common";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { CONFIG, type Config } from "./config";

/* How to talk to Instagram, Facebook and TikTok. Checked against their own pages on 27 December 2026.
   Everything that differs between them is in this file; the sender and the account pages only see `Outside`. */

const META = "v27.0";
const WAIT = 20_000;

/** What went wrong. "no": they refused, and nothing went out. "later": nothing went out, and it may work soon.
    "lost": they didn't answer, so it may or may not have happened. */
export class Trouble extends Error {
  constructor(
    readonly kind: "no" | "later" | "lost",
    readonly why: SendWhy,
    /** For our log and the admin page. Never a token. */
    readonly detail: string,
  ) {
    super(detail);
  }
}

/** The two that belong to Meta. */
export type Meta = Exclude<Platform, "tiktok">;
/** `person` is who signed in, as the platform numbers people for us. `id` is where posts go. */
export type Account = { id: string; person: string | null; name: string; token: string; refresh: string | null; expires: Date | null; refreshExpires: Date | null };
export type Fresh = Pick<Account, "token" | "refresh" | "expires" | "refreshExpires">;
export type Item = { caption: string; topic: string; image: string; alt: string };
export type Who = { id: string; token: string };
/** Where a send has got to on their side. */
export type Stage = { at: "working" } | { at: "ready" } | { at: "inbox" } | { at: "sent"; link: string | null } | { at: "gone" };

/** Their ids can be longer than a JavaScript number holds, so they are kept as text. */
const wholeNumbers = (json: string) => json.replace(/:\s*(\d{16,})(?=\s*[,}\]])/g, ':"$1"');
const soon = (seconds: unknown) => (typeof seconds === "number" && seconds > 0 ? new Date(Date.now() + seconds * 1000) : null);
/** Their own words, shortened, with anything long enough to be a secret taken out. */
const tidy = (s: unknown) => String(s ?? "").replace(/\S{40,}/g, "…").slice(0, 160);

type MetaError = { code?: number; error_subcode?: number; message?: string };
function metaTrouble(status: number, e: MetaError | undefined): Trouble {
  const { code = 0, error_subcode: sub = 0 } = e ?? {};
  const detail = `${status}, code ${code}${sub ? `/${sub}` : ""}: ${tidy(e?.message)}`;
  const no = (why: SendWhy) => new Trouble("no", why, detail);
  if (code === 190) return no("signed_out");
  if (code === 10 || (code >= 200 && code < 300)) return no("permission");
  if (code === 368 || code === 25 || sub === 2207051) return no("restricted");
  if (code === 9 && sub === 2207042) return no("limit");
  if ([36000, 36001, 36003, 9004, 352, 324].includes(code)) return no("picture");
  if (code === 36004) return no("words");
  if ([4, 17, 32, 341, 613].includes(code) || status === 429 || code === 9007) return new Trouble("later", "down", detail);
  // 506 is "you just posted this" and 24 is "that was prepared too long ago". Either way, what is really there has to be looked at.
  if ([-1, -2, 1, 2, 24, 506].includes(code) || status >= 500) return new Trouble("lost", "down", detail);
  return no("refused");
}

const TIKTOK_WHY: Record<string, SendWhy> = {
  access_token_invalid: "signed_out",
  auth_removed: "signed_out",
  scope_not_authorized: "permission",
  scope_permission_missed: "permission",
  spam_risk_user_banned_from_posting: "restricted",
  spam_risk: "restricted",
  spam_risk_too_many_pending_share: "limit",
  spam_risk_too_many_posts: "limit",
  photo_pull_failed: "picture",
  picture_size_check_failed: "picture",
  file_format_check_failed: "picture",
};

@Injectable()
export class Outside {
  /** Platforms whose keys are on this server. */
  readonly ready: Platform[];
  constructor(@Inject(CONFIG) private readonly config: Config) {
    this.ready = PLATFORMS.filter((p) => this.keys(p));
  }
  private keys(p: Platform) {
    const c = this.config;
    const [id, secret] = p === "instagram" ? [c.INSTAGRAM_ID, c.INSTAGRAM_SECRET] : p === "facebook" ? [c.FACEBOOK_ID, c.FACEBOOK_SECRET] : [c.TIKTOK_KEY, c.TIKTOK_SECRET];
    return id && secret ? { id, secret } : null;
  }
  private mine(p: Platform) {
    const keys = this.keys(p);
    if (!keys) throw new Trouble("no", "refused", `${p} has no keys`);
    return keys;
  }
  /** The real address, or the pretend one tests use. */
  private at(host: string, path: string) {
    return this.config.PLATFORMS_URL ? `${this.config.PLATFORMS_URL}/${host}${path}` : `https://${host}${path}`;
  }
  /** Where a platform sends the owner back to. It has to match what their settings say, letter for letter. */
  back(p: Platform) {
    return `${this.config.WEB_URL}/me/connected/${p}`;
  }

  private async ask(url: string, { token, form, json }: { token?: string; form?: Record<string, string>; json?: unknown } = {}) {
    let res: Response;
    let body: any;
    try {
      res = await fetch(url, {
        method: form || json ? "POST" : "GET",
        headers: { ...(token && { authorization: `Bearer ${token}` }), ...(json !== undefined && { "content-type": "application/json; charset=UTF-8" }) },
        body: form ? new URLSearchParams(form) : json !== undefined ? JSON.stringify(json) : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(WAIT),
      });
      const text = await res.text();
      body = JSON.parse(wholeNumbers(text));
    } catch (e) {
      // The address can hold a secret, so only the kind of failure is kept.
      throw new Trouble("lost", "down", e instanceof Error ? `No clear answer (${e.name})` : "No clear answer");
    }
    return { status: res.status, ok: res.ok, body };
  }
  private async meta(url: string, how: Parameters<Outside["ask"]>[1] = {}) {
    const { status, ok, body } = await this.ask(url, how);
    if (!ok || body?.error || body?.error_type) throw metaTrouble(status, body.error_type ? { code: body.code, message: body.error_message } : body.error);
    return body;
  }
  private async tiktok(path: string, how: Parameters<Outside["ask"]>[1]) {
    const { status, ok, body } = await this.ask(this.at("open.tiktokapis.com", path), how);
    // Sign-in answers with `error: "words"`, everything else with `error: { code }`, which is "ok" when it worked.
    const code: string = typeof body?.error === "string" ? body.error : (body?.error?.code ?? "ok");
    if (ok && code === "ok") return body;
    const detail = `${status}, ${tidy(code)}: ${tidy(body?.error_description ?? body?.error?.message)}`;
    if (status === 429 || code === "rate_limit_exceeded") throw new Trouble("later", "down", detail);
    if (status >= 500 || code === "internal_error") throw new Trouble("lost", "down", detail);
    throw new Trouble("no", TIKTOK_WHY[code] ?? (code === "invalid_grant" || code === "invalid_request" ? "signed_out" : "refused"), detail);
  }

  /* ── Connecting ── */

  signInUrl(p: Platform, state: string) {
    const { id } = this.mine(p);
    const [host, path, more] =
      p === "instagram"
        ? ["www.instagram.com", "/oauth/authorize", { client_id: id, scope: "instagram_business_basic,instagram_business_content_publish" }]
        : p === "facebook"
          ? ["www.facebook.com", `/${META}/dialog/oauth`, { client_id: id, scope: "pages_show_list,pages_read_engagement,pages_manage_posts" }]
          : ["www.tiktok.com", "/v2/auth/authorize/", { client_key: id, scope: "user.info.basic,video.upload" }];
    return `${this.at(host as string, path as string)}?${new URLSearchParams({ ...(more as Record<string, string>), redirect_uri: this.back(p), response_type: "code", state })}`;
  }

  async instagram(code: string): Promise<Account> {
    const { id, secret } = this.mine("instagram");
    const first = await this.meta(this.at("api.instagram.com", "/oauth/access_token"), {
      form: { client_id: id, client_secret: secret, grant_type: "authorization_code", redirect_uri: this.back("instagram"), code: code.replace(/#_$/, "") },
    });
    const got = first.data?.[0] ?? first;
    const allowed = String(got.permissions ?? "");
    if (allowed && !allowed.includes("instagram_business_content_publish")) throw new Trouble("no", "permission", "Posting was left out");
    const long = await this.meta(`${this.at("graph.instagram.com", "/access_token")}?${new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: secret, access_token: got.access_token })}`);
    const me = await this.meta(`${this.at("graph.instagram.com", `/${META}/me`)}?fields=id,user_id,username`, { token: long.access_token });
    return { id: String(me.user_id), person: me.id ? String(me.id) : null, name: `@${me.username}`, token: long.access_token, refresh: null, expires: soon(long.expires_in), refreshExpires: null };
  }

  /** A person's own key, which lasts long enough for their Pages' keys not to run out. */
  async facebookPerson(code: string): Promise<string> {
    const { id, secret } = this.mine("facebook");
    const url = this.at("graph.facebook.com", `/${META}/oauth/access_token`);
    const first = await this.meta(`${url}?${new URLSearchParams({ client_id: id, client_secret: secret, redirect_uri: this.back("facebook"), code })}`);
    const long = await this.meta(`${url}?${new URLSearchParams({ grant_type: "fb_exchange_token", client_id: id, client_secret: secret, fb_exchange_token: first.access_token })}`);
    return long.access_token;
  }
  async facebookPages(person: string): Promise<Account[]> {
    const [me, { data }] = await Promise.all([
      this.meta(`${this.at("graph.facebook.com", `/${META}/me`)}?fields=id`, { token: person }),
      this.meta(`${this.at("graph.facebook.com", `/${META}/me/accounts`)}?fields=id,name,access_token&limit=100`, { token: person }),
    ]);
    return (data as { id: string; name: string; access_token?: string }[]).flatMap((p) => (p.access_token ? [{ id: String(p.id), person: String(me.id), name: p.name, token: p.access_token, refresh: null, expires: null, refreshExpires: null }] : []));
  }

  private tiktokKeys(got: any): Fresh {
    return { token: got.access_token, refresh: got.refresh_token, expires: soon(got.expires_in), refreshExpires: soon(got.refresh_expires_in) };
  }
  async tiktokAccount(code: string): Promise<Account> {
    const { id, secret } = this.mine("tiktok");
    const got = await this.tiktok("/v2/oauth/token/", { form: { client_key: id, client_secret: secret, code, grant_type: "authorization_code", redirect_uri: this.back("tiktok") } });
    if (!String(got.scope ?? "").includes("video.upload")) throw new Trouble("no", "permission", "Posting was left out");
    const me = await this.tiktok("/v2/user/info/?fields=open_id,display_name", { token: got.access_token });
    return { id: got.open_id, person: got.open_id, name: tidy(me.data.user.display_name), ...this.tiktokKeys(got) };
  }

  /** A newer key for the same account. TikTok's old one stops working the moment this answers. */
  async renew(p: Platform, old: { token: string; refresh: string | null }): Promise<Fresh> {
    if (p === "tiktok") {
      const { id, secret } = this.mine(p);
      return this.tiktokKeys(await this.tiktok("/v2/oauth/token/", { form: { client_key: id, client_secret: secret, grant_type: "refresh_token", refresh_token: old.refresh ?? "" } }));
    }
    const got = await this.meta(`${this.at("graph.instagram.com", "/refresh_access_token")}?${new URLSearchParams({ grant_type: "ig_refresh_token", access_token: old.token })}`);
    return { token: got.access_token, refresh: null, expires: soon(got.expires_in), refreshExpires: null };
  }

  /** Tells the platform we are done. Only TikTok has a way to; the others end when the owner removes us there. */
  async revoke(p: Platform, token: string) {
    if (p !== "tiktok") return;
    const { id, secret } = this.mine(p);
    await this.ask(this.at("open.tiktokapis.com", "/v2/oauth/revoke/"), { form: { client_key: id, client_secret: secret, token } });
  }

  /** Who a message from Meta is about, and when they asked. null when Meta didn't sign it. Its pages don't say which of the two
      secrets signs Instagram's, and both are only ours and theirs, so either will do. */
  signedBy(p: Meta, signed: string): { person: string; at: Date } | null {
    const [sign = "", words = ""] = signed.split(".", 2);
    const right = (["instagram", "facebook"] as const).some((x) => {
      const keys = this.keys(x);
      if (!keys) return false;
      const ours = createHmac("sha256", keys.secret).update(words).digest();
      const theirs = Buffer.from(sign, "base64url");
      return ours.length === theirs.length && timingSafeEqual(ours, theirs);
    });
    if (!right || !this.ready.includes(p)) return null;
    try {
      const said = z
        .object({ algorithm: z.string().regex(/^HMAC-SHA256$/i), user_id: z.union([z.string(), z.number().transform(String)]).pipe(z.string().min(1).max(64)), issued_at: z.number().positive().optional() })
        .safeParse(JSON.parse(wholeNumbers(Buffer.from(words, "base64url").toString("utf8"))));
      // Never later than now, whatever it says, so it can't reach an account connected afterwards.
      return said.success ? { person: said.data.user_id, at: new Date(Math.min(Date.now(), (said.data.issued_at ?? Infinity) * 1000)) } : null;
    } catch {
      return null;
    }
  }

  /* ── Posting ── */

  /** Instagram first: hand over the picture and words. Nothing shows until `instagramPublish`, so doing this twice is harmless. */
  async instagramPrepare(who: Who, item: Item): Promise<string> {
    const made = await this.meta(this.at("graph.instagram.com", `/${META}/${who.id}/media`), { token: who.token, form: { image_url: item.image, caption: item.caption, alt_text: item.alt } });
    return String(made.id);
  }
  /** A prepared post can only ever be published once, so asking its status always settles whether it went out. */
  async instagramStage(who: Who, prepared: string): Promise<Stage> {
    const { status_code } = await this.meta(`${this.at("graph.instagram.com", `/${META}/${prepared}`)}?fields=status_code`, { token: who.token });
    if (status_code === "PUBLISHED") return { at: "sent", link: null };
    if (status_code === "ERROR") throw new Trouble("no", "picture", "Instagram couldn’t prepare it");
    return { at: status_code === "FINISHED" ? "ready" : status_code === "EXPIRED" ? "gone" : "working" };
  }
  async instagramPublish(who: Who, prepared: string): Promise<string | null> {
    const { id } = await this.meta(this.at("graph.instagram.com", `/${META}/${who.id}/media_publish`), { token: who.token, form: { creation_id: prepared } });
    // It is out by now. Not getting the link must not look like a failure.
    return this.meta(`${this.at("graph.instagram.com", `/${META}/${id}`)}?fields=permalink`, { token: who.token }).then((m) => m.permalink ?? null, () => null);
  }

  async facebookPost(who: Who, item: Item): Promise<string | null> {
    const made = await this.meta(this.at("graph.facebook.com", `/${META}/${who.id}/photos`), { token: who.token, form: { url: item.image, caption: item.caption, alt_text_custom: item.alt } });
    return made.post_id ? `https://www.facebook.com/${made.post_id}` : null;
  }
  /** Looks for our post on the Page, for when Facebook stopped answering while we were posting. */
  async facebookFind(who: Who, item: Item, since: Date): Promise<Stage> {
    const from = Math.floor(since.getTime() / 1000) - 120;
    const { data } = await this.meta(`${this.at("graph.facebook.com", `/${META}/${who.id}/feed`)}?fields=message,permalink_url,created_time&since=${from}&limit=25`, { token: who.token });
    const same = (s: string) => s.replace(/\s+/g, " ").trim();
    const found = (data as { message?: string; permalink_url?: string }[]).find((p) => same(p.message ?? "") === same(item.caption));
    return found ? { at: "sent", link: found.permalink_url ?? null } : { at: "gone" };
  }

  /** Puts a draft in the owner's TikTok inbox. They choose who sees it and tap Post, which TikTok insists on. */
  async tiktokDraft(who: Who, item: Item): Promise<string> {
    const made = await this.tiktok("/v2/post/publish/content/init/", {
      token: who.token,
      json: {
        media_type: "PHOTO",
        post_mode: "MEDIA_UPLOAD",
        post_info: { title: item.topic.slice(0, 90), description: item.caption.slice(0, 4000) },
        source_info: { source: "PULL_FROM_URL", photo_images: [item.image], photo_cover_index: 0 },
      },
    });
    return made.data.publish_id;
  }
  async tiktokStage(who: Who, draft: string): Promise<Stage> {
    const { data } = await this.tiktok("/v2/post/publish/status/fetch/", { token: who.token, json: { publish_id: draft } });
    if (data.status === "PUBLISH_COMPLETE") return { at: "sent", link: null };
    if (data.status === "SEND_TO_USER_INBOX") return { at: "inbox" };
    if (data.status === "FAILED") throw new Trouble(data.fail_reason === "internal" ? "later" : "no", TIKTOK_WHY[data.fail_reason] ?? "refused", tidy(data.fail_reason));
    return { at: "working" };
  }
}
