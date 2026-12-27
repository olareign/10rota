import { Body, Controller, Get, Headers, HttpCode, Inject, Injectable, Param, Post, Res, type OnModuleDestroy } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { FACTS_MAX, PHOTOS_MAX, SHOT_MAX, addPost, nextToWrite, rewrite, sampleChange, sampleChat, shotSchema, talk, writeSchema, type Post as Card, type Workspace, type Write, type Written } from "@10rota/shared";
import type { Response } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Budget, type Use } from "./budget";
import { Switches } from "./switches";
import { Claude, Unwritten } from "./claude";
import { CONFIG, type Config } from "./config";
import { Db, type Tx } from "./db";
import { For, Me, No, read, type Person } from "./http";
import { PHOTO, SITE, askChange, askChat, askNext, changeShape, chatShape, photoShape, postShape, problems, rules, siteShape, toWords } from "./prompt";
import { load } from "./store";
import { GONE, Workspaces, commit } from "./workspace";

type Done = { ws: Workspace; said: string; posts?: number; facts?: string[]; target?: string | null };
const KEY = z.uuid("Each change needs its own key.");
/** Photos nobody has looked at yet that one request may stop to look at. */
const CATCH_UP = 3;

/** Asks for words, then puts them into the records. The asking happens outside any transaction, because it takes seconds
    and would keep everyone else waiting. So whatever it was based on is checked again before anything is saved. */
@Injectable()
export class Writer implements OnModuleDestroy {
  private readonly claude: Claude | null;
  private readonly going = new Set<Promise<unknown>>();
  constructor(
    @Inject(CONFIG) config: Config,
    @Inject(Db) private readonly db: Db,
    @Inject(Budget) private readonly budget: Budget,
    @Inject(Switches) private readonly switches: Switches,
    @Inject(Workspaces) private readonly workspaces: Workspaces,
  ) {
    this.claude = config.ANTHROPIC_API_KEY ? new Claude(config.ANTHROPIC_API_KEY, config.ANTHROPIC_URL) : null;
    if (!this.claude && config.NODE_ENV === "production") console.warn("Staff can’t write. Add ANTHROPIC_API_KEY to switch it on.");
  }
  /** Closing waits for what is on its way. */
  async onModuleDestroy() {
    await Promise.all(this.going);
  }
  private later(work: Promise<unknown>) {
    const safe = work.catch((e: unknown) => console.error("Left undone after writing:", e instanceof Error ? e.message : e));
    this.going.add(safe);
    void safe.finally(() => this.going.delete(safe));
  }

  async write(person: Person, input: unknown, sentKey: string | undefined): Promise<Written> {
    const asked = read(writeSchema, input);
    const key = read(KEY, sentKey);
    const id = person.businessId!;
    const ws = await this.workspaces.open(id);
    if (ws.stopped) throw new No(422, "This account is stopped, so nothing can be changed. Please contact 10rota.");
    if (ws.demo) return this.sample(person, asked, key);
    if (!person.confirmed) throw new No(403, `Confirm your email first, then ${ws.social.name} can write for you.`, "email");
    const again = await this.repeat(person, key, ws.social.name);
    if (again) return again;
    // Two screens can both notice that a post is due. The second one finds nothing left to do.
    if (asked.type === "next" && !nextToWrite(ws)) return { said: "", ws };
    const post = asked.type === "change" ? this.checked(ws, asked.id, asked.version) : undefined;

    const use = await this.budget.claim(id, key, asked.type, ws.social.name);
    let spent: number | null = 0;
    try {
      const { answer, cost } = await this.answer(use, asked, id, ws, post);
      spent = cost;
      const live = await this.switches.now();
      const done = await this.db.business(id, async (tx) => {
        const now = await load(tx, id, { ...live, writing: true }, true);
        if (!now) throw new No(404, GONE);
        const next = answer(now);
        const saved = await commit(tx, person, now, next.ws, { key, action: `write.${asked.type === "chat" ? (next.posts ? "post" : "chat") : asked.type}`, target: next.target ?? null, said: next.said });
        const result = { said: next.said, ...(next.facts && { facts: next.facts }) };
        await tx.query("update uses set status = 'done', cost = $2, posts = $3, result = $4 where id = $1", [use.id, cost, next.posts ?? 0, result]);
        return { ...result, ws: saved };
      });
      this.later(this.budget.warn());
      return { ...done, ws: { ...done.ws, writing: await this.budget.open() } };
    } catch (e) {
      const words = this.why(e, asked, ws.social.name);
      if (e instanceof Unwritten) spent = e.sure ? e.cost : null;
      await this.budget.failed(use, e instanceof Unwritten ? e.problem : e instanceof No ? "The post changed while it was being written" : "Something broke while saving", spent);
      if (!(e instanceof Unwritten || e instanceof No)) console.error(e);
      throw words;
    }
  }

  private checked(ws: Workspace, id: string, version: number): Card {
    const post = ws.posts.find((p) => p.id === id);
    if (!post) throw new No(422, "That post is no longer here.");
    if (post.status !== "review") throw new No(422, "Only a post waiting for you can be changed this way.");
    if (post.version !== version) throw new No(422, "This post has changed. Read it again before you ask.");
    return post;
  }

  /** The same request again gets the first one's answer, and waits for it if it is still on its way. */
  private async repeat(person: Person, key: string, staff: string): Promise<Written | null> {
    for (let i = 0; i < 100; i++) {
      const before = await this.budget.before(person, key);
      if (!before) return null;
      if (before.status === "done") return { ...before.result!, ws: await this.workspaces.open(person.businessId!) };
      if (before.status === "failed" || before.stale) throw new No(502, `${staff} couldn’t write that just now. Nothing has changed.`);
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new No(409, `${staff} is still writing. Give it a moment.`);
  }

  /** Does the slow part, and gives back what to do with the answer once the records are locked. */
  private async answer(use: Use, asked: Write, businessId: string, ws: Workspace, post?: Card): Promise<{ answer: (now: Workspace) => Done; cost: number }> {
    const claude = this.claude!;
    const system = rules(ws);
    const text = (words: string) => [{ type: "text" as const, text: words }];
    const need = <T>(r: { ok: true; ws: Workspace; said: string } | { ok: false; error: string }, more: T) => {
      if (!r.ok) throw new No(409, r.error);
      return { ws: r.ws, said: r.said, ...more };
    };
    if (asked.type === "change" || asked.type === "next") ws = await this.lookAtPhotos(businessId, ws);

    switch (asked.type) {
      case "change": {
        const said = `${asked.text}\n${post!.caption}`;
        const { answer: d, cost } = await claude.ask(use.model, { system, content: text(askChange(ws, post!, asked.how, asked.text)), shape: changeShape, effort: "medium", check: (d) => problems(ws, d.caption, said) });
        const note = d.note.trim().slice(0, 200) || "I changed it the way you asked.";
        return { cost, answer: (now) => need(rewrite(now, asked.id, asked.version, toWords(ws, d, post, asked.how, asked.text), note, new Date()), { target: asked.id }) };
      }
      case "next": {
        const due = nextToWrite(ws);
        const { answer: d, cost } = await claude.ask(use.model, { system, content: text(askNext(ws)), shape: postShape, effort: "medium", check: (d) => problems(ws, d.caption, "") });
        const words = toWords(ws, d);
        const old = ws.posts.find((p) => p.id === due);
        return {
          cost,
          answer: (now) => {
            if (away(now)) throw new No(409, "The staff were paused.");
            if (old) return need(rewrite(now, old.id, old.version, words, "", new Date()), { posts: 1, target: old.id });
            const made = addPost(now, words, new Date());
            if (!made) throw new No(409, "There are plenty of posts waiting.");
            return { ws: made.ws, said: "", posts: 1, target: made.id };
          },
        };
      }
      case "chat": {
        // What the owner said counts as true, and so does what the staff asked just before, because this may be the "yes" to it.
        // Anything else the staff said doesn't, or it could make something up now and trust it later.
        const recent = ws.chat.slice(-10);
        const talked = [...recent.filter((m, i) => m.from === "you" || i === recent.length - 1).map((m) => m.text), asked.text].join("\n");
        const { answer: d, cost } = await claude.ask(use.model, { system, content: text(askChat(ws, asked.text, new Date())), shape: chatShape, effort: "medium", check: (d) => (d.post ? problems(ws, d.post.caption, talked) : "") });
        const reply = d.reply.trim().slice(0, 900) || "Done.";
        const picks = d.picks.map((p) => p.trim()).filter((p) => p && p.length <= 60).slice(0, 3);
        return {
          cost,
          answer: (now) => {
            const made = d.post && !away(now) ? addPost(now, toWords(ws, d.post), new Date()) : null;
            const words = d.post && !made ? "I couldn’t add another post. Check the ones waiting first, then ask me again." : reply;
            return { ws: talk(made?.ws ?? now, asked.text, { text: words, post: made?.id ?? null, picks }), said: "", posts: made ? 1 : 0, target: made?.id ?? null };
          },
        };
      }
      case "site": {
        const host = new URL(asked.website).hostname.replace(/^www\./, "");
        const { answer: d, cost } = await claude.ask(use.model, {
          system: SITE,
          content: text(`Read ${asked.website} and list the facts.`),
          shape: siteShape,
          effort: "low",
          tools: [{ type: "web_fetch_20260318", name: "web_fetch", max_uses: 2, max_content_tokens: 8000, allowed_domains: [host], allowed_callers: ["direct"] }],
        });
        return {
          cost,
          answer: (now) => {
            const known = new Set(now.knows.facts.map((f) => f.text.toLowerCase()));
            const facts = [...new Set(d.facts.map((f) => f.trim().slice(0, 160)))].filter((f) => f.length >= 3 && !known.has(f.toLowerCase())).slice(0, Math.min(12, FACTS_MAX - now.knows.facts.length));
            return {
              ws: { ...now, business: { ...now.business, website: asked.website } },
              said: facts.length ? "Here’s what I found. Keep what’s right." : "I couldn’t find anything new to use there. Add a few facts yourself.",
              facts,
            };
          },
        };
      }
    }
  }

  /** What to tell the owner. The cause is for our log and the admin page. */
  private why(e: unknown, asked: Write, staff: string) {
    if (e instanceof No) return e;
    if (e instanceof Unwritten && e.refused) return new No(422, `${staff} can’t write that one. Try asking for something else.`);
    const words = {
      change: "I couldn’t write that just now. Your post hasn’t changed.",
      next: "The next post isn’t written yet.",
      chat: "I couldn’t answer just now. Try again in a moment.",
      site: "I couldn’t read that website just now. Try again, or add a few facts yourself.",
    };
    return new No(502, words[asked.type]);
  }

  /* The sample shop: the same steps with ready-made words, so nothing a stranger does is paid for. */
  private sample(person: Person, asked: Write, key: string): Promise<Written> {
    const id = person.businessId!;
    return this.db.business(id, async (tx) => {
      const ws = await load(tx, id, { writing: true, open: [] }, true);
      if (!ws) throw new No(404, GONE);
      const before = await tx.query<{ said: string }>("select said from events where business_id = $1 and key = $2", [id, key]);
      if (before.rows[0]) return { said: before.rows[0].said, ws };
      if (asked.type === "next") return { said: "", ws };
      if (asked.type === "site") throw new No(422, "The sample shop is already set up. Start free to have your own website read.");
      const now = new Date();
      const next = asked.type === "chat" ? { ok: true as const, said: "", ws: sampleChat(ws, asked.text, now) } : sampleChange(ws, asked.id, asked.version, asked.how, now);
      if (!next.ok) throw new No(422, next.error);
      return { said: next.said, ws: await commit(tx, person, ws, next.ws, { key, action: `write.${asked.type}`, target: null, said: next.said }) };
    });
  }

  /* ── Photos ──────────────────────────────────────────────────────────────────────────────────────────────────── */
  async addPhoto(person: Person, input: unknown, sentKey: string | undefined): Promise<Written> {
    const { photo } = read(shotSchema, input);
    const key = read(KEY, sentKey);
    const data = Buffer.from(photo, "base64");
    if (data.length > SHOT_MAX || !data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) throw new No(400, "Choose another photo.", "photo");
    let made = "";
    const done = await this.changePhotos(person, key, "photo.add", "Photo added.", async (tx, ws) => {
      if (ws.demo) throw new No(422, "The sample shop has its own photos. Start free to add yours.");
      if (ws.photos.length >= PHOTOS_MAX) throw new No(422, `You can keep ${PHOTOS_MAX} photos. Remove one first.`);
      made = (await tx.query<{ id: string }>("insert into photos (business_id, data) values ($1, $2) returning id", [person.businessId, data])).rows[0]!.id;
    });
    // Looked at afterwards, so adding a photo is quick. If it doesn't work, it is tried again before the next post.
    if (made && done.ws.writing && person.confirmed) this.later(this.lookAt(person.businessId!, made, done.ws.social.name));
    return done;
  }

  removePhoto(person: Person, input: string, sentKey: string | undefined): Promise<Written> {
    const id = read(z.uuid("That photo is no longer here."), input);
    return this.changePhotos(person, read(KEY, sentKey), "photo.remove", "Photo removed.", async (tx, ws) => {
      const photo = ws.photos.find((p) => p.id === id);
      if (!photo) throw new No(404, "That photo is no longer here.");
      // A post that uses it still has to show it.
      const kept = ws.posts.some((p) => p.image === photo.src || p.change?.from.image === photo.src);
      await tx.query(kept ? "update photos set removed_at = now() where id = $1" : "delete from photos where id = $1", [id]);
    });
  }

  private async changePhotos(person: Person, key: string, action: string, said: string, change: (tx: Tx, ws: Workspace) => Promise<void>): Promise<Written> {
    const id = person.businessId!;
    const live = await this.switches.now();
    return this.db.business(id, async (tx) => {
      const ws = await load(tx, id, live, true);
      if (!ws) throw new No(404, GONE);
      const before = await tx.query("select from events where business_id = $1 and key = $2", [id, key]);
      if (before.rowCount) return { said, ws };
      if (ws.stopped) throw new No(422, "This account is stopped, so nothing can be changed. Please contact 10rota.");
      await change(tx, ws);
      const saved = await commit(tx, person, ws, ws, { key, action, target: null, said });
      return { said, ws: { ...(await load(tx, id, live))!, rev: saved.rev } };
    });
  }

  async photo(person: Person, input: string): Promise<Buffer> {
    const id = z.uuid().safeParse(input);
    const found = id.success && (await this.db.business(person.businessId!, (tx) => tx.query<{ data: Buffer | null }>("select data from photos where id = $1", [id.data])));
    if (!found || !found.rows[0]?.data) throw new No(404, "That photo is no longer here.");
    return found.rows[0].data;
  }

  /** Looks at a photo once and keeps a few words about it, so choosing a picture for a post costs next to nothing. */
  private async lookAt(businessId: string, photoId: string, staff: string): Promise<string> {
    const use = await this.budget.claim(businessId, randomUUID(), "photo", staff);
    try {
      const { rows } = await this.db.business(businessId, (tx) => tx.query<{ data: Buffer }>("select data from photos where id = $1", [photoId]));
      if (!rows[0]) throw new Unwritten("The photo was removed first", 0);
      const { answer, cost } = await this.claude!.ask(use.model, {
        system: PHOTO,
        content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: rows[0].data.toString("base64") } }, { type: "text", text: "What is in this photo?" }],
        shape: photoShape,
        effort: "low",
      });
      const about = answer.about.trim().slice(0, 200);
      await this.db.business(businessId, async (tx) => {
        await tx.query("update photos set about = $2 where id = $1", [photoId, about]);
        // So a screen that is open takes this as newer.
        await tx.query("update businesses set rev = rev + 1 where id = $1", [businessId]);
        await tx.query("update uses set status = 'done', cost = $2 where id = $1", [use.id, cost]);
      });
      return about;
    } catch (e) {
      await this.budget.failed(use, e instanceof Unwritten ? e.problem : "Something broke while looking at a photo", e instanceof Unwritten ? (e.sure ? e.cost : null) : null);
      throw e;
    }
  }

  /** Any photo that hasn't been looked at yet gets its turn first. A photo that can't be is simply not used. */
  private async lookAtPhotos(businessId: string, ws: Workspace): Promise<Workspace> {
    const unseen = ws.photos.filter((p) => !p.about).slice(0, CATCH_UP);
    if (!unseen.length) return ws;
    const seen = new Map(await Promise.all(unseen.map(async (p) => [p.id, await this.lookAt(businessId, p.id, ws.social.name).catch(() => "")] as const)));
    return { ...ws, photos: ws.photos.map((p) => ({ ...p, about: seen.get(p.id) ?? p.about })) };
  }
}

/** While it was writing, an admin or the owner may have paused the staff. */
const away = (ws: Workspace) => ws.social.paused || ws.stopped;

@For("owner")
@Controller()
export class WriteController {
  constructor(@Inject(Writer) private readonly writer: Writer) {}

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @HttpCode(200)
  @Post("write")
  write(@Me() me: Person, @Body() body: unknown, @Headers("idempotency-key") key?: string) {
    return this.writer.write(me, body, key);
  }

  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  @HttpCode(200)
  @Post("photos")
  add(@Me() me: Person, @Body() body: unknown, @Headers("idempotency-key") key?: string) {
    return this.writer.addPhoto(me, body, key);
  }

  @HttpCode(200)
  @Post("photos/:id/remove")
  remove(@Me() me: Person, @Param("id") id: string, @Headers("idempotency-key") key?: string) {
    return this.writer.removePhoto(me, id, key);
  }

  @Get("photos/:id")
  async photo(@Me() me: Person, @Param("id") id: string, @Res() res: Response) {
    res.type("image/jpeg").set("x-content-type-options", "nosniff").end(await this.writer.photo(me, id));
  }
}
