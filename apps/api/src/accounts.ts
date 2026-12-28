import { Body, Controller, Get, HttpCode, Inject, Injectable, Param, Post, Query, Res } from "@nestjs/common";
import { PLATFORM_NAME, accountOff, accountOn, choosePageSchema, connectSchema, finishSchema, platformSchema, type Finished, type Platform, type Workspace } from "@10rota/shared";
import type { Response } from "express";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { CONFIG, type Config } from "./config";
import { Db, type Tx } from "./db";
import { For, Me, No, hash, read, type Person } from "./http";
import { Outside, Trouble, type Account } from "./platforms";
import { seal, unseal } from "./seal";
import { load, type Live } from "./store";
import { Switches } from "./switches";
import { GONE, commit } from "./workspace";

const MINUTES = 15;
const RAN_OUT = "That sign-in ran out. Connect again.";

/** Wipes what a platform told us about posts that went there. What happened to each stays, so none can go twice, and an unfinished
    TikTok draft is no longer looked at. */
export const forget = (tx: Tx, business: string, platform: Platform) =>
  tx.query("update sends set link = null, outside_id = null, detail = null, next_at = null where business_id = $1 and platform = $2 and status not in ('waiting','sending')", [business, platform]);

/** Connecting and disconnecting the owner's accounts. They sign in on the platform's own page, so we never see a password. */
@Injectable()
export class Accounts {
  private readonly key: Buffer;
  constructor(
    @Inject(CONFIG) config: Config,
    @Inject(Db) private readonly db: Db,
    @Inject(Outside) private readonly outside: Outside,
    @Inject(Switches) private readonly switches: Switches,
  ) {
    this.key = Buffer.from(config.TOKENS_KEY ?? "", "hex");
  }
  lock(business: string, what: string, secret: string) {
    return seal(this.key, `${business}:${what}`, secret);
  }
  unlock(business: string, what: string, sealed: Buffer) {
    return unseal(this.key, `${business}:${what}`, sealed);
  }

  /** Where to send the owner to sign in. A sample is connected on the spot, because nothing it does is real. */
  async connect(me: Person, input: unknown, body: unknown): Promise<{ url: string } | Finished> {
    const platform = read(platformSchema, input);
    const { post = null } = read(connectSchema, body ?? {});
    if (!me.confirmed) throw new No(403, "Confirm your email first.", "email");
    const id = me.businessId!;
    const live = await this.switches.now();
    const ws = await this.db.business(id, (tx) => load(tx, id, live));
    this.usable(ws);
    if (ws.demo) return this.settle(me, platform, null, post, live);
    if (!ws.open.includes(platform)) throw new No(409, `${PLATFORM_NAME[platform]} opens soon.`);
    const state = randomBytes(32).toString("base64url");
    await this.db.system(async (tx) => {
      await tx.query("delete from connect_tries where expires_at < now() or (user_id = $1 and platform = $2)", [me.id, platform]);
      await tx.query("insert into connect_tries (state_hash, user_id, business_id, platform, post_id, expires_at) values ($1, $2, $3, $4, $5, now() + make_interval(mins => $6))", [hash(state), me.id, id, platform, post, MINUTES]);
    });
    return { url: this.outside.signInUrl(platform, state) };
  }

  private usable(ws: Workspace | null): asserts ws is Workspace {
    if (!ws) throw new No(404, GONE);
    if (ws.stopped) throw new No(422, "This account is stopped, so nothing can be changed. Please contact 10rota.");
  }

  /** Uses up the note we made when they left. Only the same person, for the same business and platform, can use it, once. */
  private async take(me: Person, platform: Platform, state: string, choosing: boolean) {
    const { rows } = await this.db.pool.query<{ post_id: string | null; token: Buffer | null }>(
      "delete from connect_tries where state_hash = $1 and user_id = $2 and business_id = $3 and platform = $4 and expires_at > now() and (token is not null) = $5 returning post_id, token",
      [hash(state), me.id, me.businessId, platform, choosing],
    );
    if (!rows[0]) throw new No(410, RAN_OUT);
    return rows[0];
  }

  /** They are back from the platform with a one-use code. */
  async finish(me: Person, input: unknown, body: unknown): Promise<Finished> {
    const platform = read(platformSchema, input);
    const { code, state } = read(finishSchema, body);
    const { post_id: post } = await this.take(me, platform, state, false);
    return this.clearly(platform, async () => {
      if (platform === "instagram") return this.settle(me, platform, await this.outside.instagram(code), post);
      if (platform === "tiktok") return this.settle(me, platform, await this.outside.tiktokAccount(code), post);
      const person = await this.outside.facebookPerson(code);
      const pages = await this.outside.facebookPages(person);
      if (!pages.length) throw new No(422, "We couldn’t find a Page. Connect again, choose your Page, and leave every box ticked.", "page");
      if (pages.length === 1) return this.settle(me, platform, pages[0]!, post);
      await this.db.pool.query("insert into connect_tries (state_hash, user_id, business_id, platform, post_id, token, expires_at) values ($1, $2, $3, $4, $5, $6, now() + make_interval(mins => $7))", [
        hash(state),
        me.id,
        me.businessId,
        platform,
        post,
        this.lock(me.businessId!, "choosing", person),
        MINUTES,
      ]);
      return { post, pages: pages.map(({ id, name }) => ({ id, name })) };
    });
  }

  /** The Pages to choose from, for when the choosing screen is opened again. */
  async pages(me: Person, input: unknown): Promise<Finished> {
    const state = read(z.string().min(20, RAN_OUT).max(200, RAN_OUT), input);
    const { rows } = await this.db.pool.query<{ post_id: string | null; token: Buffer }>(
      "select post_id, token from connect_tries where state_hash = $1 and user_id = $2 and business_id = $3 and platform = 'facebook' and token is not null and expires_at > now()",
      [hash(state), me.id, me.businessId],
    );
    const row = rows[0];
    if (!row) throw new No(410, RAN_OUT);
    const pages = await this.clearly("facebook", () => this.outside.facebookPages(this.unlock(me.businessId!, "choosing", row.token)));
    return { post: row.post_id, pages: pages.map(({ id, name }) => ({ id, name })) };
  }
  async choose(me: Person, body: unknown): Promise<Finished> {
    const { state, page } = read(choosePageSchema, body);
    const { post_id: post, token } = await this.take(me, "facebook", state, true);
    return this.clearly("facebook", async () => {
      // Asked again rather than believed: only a Page this person really manages can be connected.
      const found = (await this.outside.facebookPages(this.unlock(me.businessId!, "choosing", token!))).find((p) => p.id === page);
      if (!found) throw new No(422, "We couldn’t find that Page. Connect again.");
      return this.settle(me, "facebook", found, post);
    });
  }

  private async clearly<T>(platform: Platform, work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (e) {
      if (!(e instanceof Trouble)) throw e;
      console.error(`Connecting ${platform} didn’t work: ${e.detail}`);
      throw new No(502, e.why === "permission" ? "Something was left out. Connect again and leave every box ticked." : `${PLATFORM_NAME[platform]} didn’t finish connecting. Try again.`, e.why === "permission" ? "boxes" : undefined);
    }
  }

  /** Saves the account. Posts it missed while signed out start again. `account` is null for a sample. */
  private async settle(me: Person, platform: Platform, account: Account | null, post: string | null, live?: Live): Promise<Finished> {
    const id = me.businessId!;
    const now = live ?? (await this.switches.now());
    return this.db.system(async (tx) => {
      const ws = await load(tx, id, now, true);
      this.usable(ws);
      const old = await tx.query<{ outside_id: string | null }>("select outside_id from connections where business_id = $1 and platform = $2", [id, platform]);
      const name = account?.name ?? ws.names[platform] ?? (platform === "facebook" ? ws.business.name : "@adahomes");
      await tx.query(
        `insert into connections (business_id, platform, name, outside_id, token, refresh, expires_at, refresh_expires_at, person_id) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         on conflict (business_id, platform) do update set name = excluded.name, status = 'on', outside_id = excluded.outside_id, token = excluded.token, refresh = excluded.refresh,
           expires_at = excluded.expires_at, refresh_expires_at = excluded.refresh_expires_at, person_id = excluded.person_id, connected_at = now(), emailed_at = null`,
        [id, platform, name, account?.id ?? null, account && this.lock(id, platform, account.token), account?.refresh ? this.lock(id, `${platform}:refresh`, account.refresh) : null, account?.expires ?? null, account?.refreshExpires ?? null, account?.person ?? null],
      );
      const same = old.rows[0]?.outside_id === (account?.id ?? null);
      if (old.rows[0] && !same) await forget(tx, id, platform);
      await commit(tx, me, ws, accountOn(ws, platform, name, new Date(), same), { key: randomUUID(), action: "account.on", target: platform, said: `${PLATFORM_NAME[platform]} is connected.` });
      return { name, post };
    });
  }

  async disconnect(me: Person, input: unknown) {
    const platform = read(platformSchema, input);
    const id = me.businessId!;
    const live = await this.switches.now();
    const { said, token } = await this.db.system(async (tx) => {
      const ws = await load(tx, id, live, true);
      this.usable(ws);
      const said = `${PLATFORM_NAME[platform]} is disconnected.`;
      if (ws.sends.some((s) => s.platform === platform && s.status === "sending")) throw new No(409, "A post is going out there right now. Give it a moment.");
      const { rows } = await tx.query<{ token: Buffer | null }>("delete from connections where business_id = $1 and platform = $2 returning token", [id, platform]);
      if (!rows[0]) return { said, token: null };
      await commit(tx, me, ws, accountOff(ws, platform, new Date()), { key: randomUUID(), action: "account.off", target: platform, said });
      await forget(tx, id, platform);
      return { said, token: rows[0].token };
    });
    // It is already gone here. Telling the platform is a courtesy that may fail.
    if (token) await this.outside.revoke(platform, this.unlock(id, platform, token)).catch(() => console.error(`${platform} wasn’t told about a disconnect`));
    return { said };
  }

  /** The key to post with, made new when it is about to run out. The row stays locked meanwhile: a TikTok key can be renewed only once. */
  async open(tx: Tx, business: string, platform: Platform) {
    const { rows } = await tx.query<{ outside_id: string; token: Buffer; refresh: Buffer | null; expires_at: Date | null; connected_at: Date }>(
      "select outside_id, token, refresh, expires_at, connected_at from connections where business_id = $1 and platform = $2 and status = 'on' and token is not null for update",
      [business, platform],
    );
    const row = rows[0];
    if (!row) throw new Trouble("no", "signed_out", "Not connected");
    let token = this.unlock(business, platform, row.token);
    if (platform === "tiktok" && row.expires_at && row.expires_at.getTime() < Date.now() + 10 * 60_000) token = await this.renew(tx, business, platform, token, row.refresh);
    return { id: row.outside_id, token, connectedAt: row.connected_at };
  }
  async renew(tx: Tx, business: string, platform: Platform, token: string, refresh: Buffer | null) {
    const next = await this.outside.renew(platform, { token, refresh: refresh && this.unlock(business, `${platform}:refresh`, refresh) });
    await tx.query("update connections set token = $3, refresh = $4, expires_at = $5, refresh_expires_at = $6 where business_id = $1 and platform = $2", [
      business,
      platform,
      this.lock(business, platform, next.token),
      next.refresh && this.lock(business, `${platform}:refresh`, next.refresh),
      next.expires,
      next.refreshExpires,
    ]);
    return next.token;
  }
}

@For("owner")
@Controller("accounts")
export class AccountController {
  constructor(@Inject(Accounts) private readonly accounts: Accounts) {}

  @HttpCode(200)
  @Post(":platform/connect")
  connect(@Me() me: Person, @Param("platform") platform: string, @Body() body: unknown) {
    return this.accounts.connect(me, platform, body);
  }
  @HttpCode(200)
  @Post(":platform/finish")
  finish(@Me() me: Person, @Param("platform") platform: string, @Body() body: unknown) {
    return this.accounts.finish(me, platform, body);
  }
  @HttpCode(200)
  @Post(":platform/disconnect")
  disconnect(@Me() me: Person, @Param("platform") platform: string) {
    return this.accounts.disconnect(me, platform);
  }
  @Get("facebook/pages")
  pages(@Me() me: Person, @Query("state") state: unknown) {
    return this.accounts.pages(me, state);
  }
  @HttpCode(200)
  @Post("facebook/page")
  choose(@Me() me: Person, @Body() body: unknown) {
    return this.accounts.choose(me, body);
  }
}

/** A platform fetches a post's picture from us, without signing in. It works only while that post is going out. */
@For("public")
@Controller("picture")
export class PictureController {
  constructor(@Inject(Db) private readonly db: Db) {}
  @Get(":pic")
  async picture(@Param("pic") input: string, @Res() res: Response) {
    const pic = z.uuid().safeParse(input);
    const { rows } = pic.success
      ? await this.db.pool.query<{ data: Buffer | null }>(
          `select h.data from sends s join posts p on p.business_id = s.business_id and p.id = s.post_id
             join photos h on h.business_id = s.business_id and '/me/photos/' || h.id = p.data ->> 'image'
           where s.pic = $1 and (s.status = 'sending' or (s.status in ('sent','inbox') and s.at > now() - interval '1 hour'))`,
          [pic.data],
        )
      : { rows: [] };
    if (!rows[0]?.data) throw new No(404, "We couldn’t find that.");
    res.set({ "content-type": "image/jpeg", "cache-control": "no-store" }).send(rows[0].data);
  }
}
