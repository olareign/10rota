import { Body, Controller, Get, HttpCode, Inject, Injectable, Param, Post, Query } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import {
  ADMIN_PAGE,
  PLATFORM_NAME,
  accountOff,
  changeSends,
  deleteMineSchema,
  deletionActionSchema,
  deletionCode,
  deletionLinkSchema,
  deletionQuery,
  forgotSchema,
  type Deletion as Request,
  type DeletionFrom,
  type DeletionPage,
  type DeletionRow,
} from "@10rota/shared";
import { randomBytes, randomInt } from "node:crypto";
import { z } from "zod";
import { Accounts, forget } from "./accounts";
import { like, note, paged } from "./admin";
import { Auth } from "./auth";
import { CONFIG, type Config } from "./config";
import { Db, type Tx } from "./db";
import { For, Me, No, hash, read, type Person } from "./http";
import { DELETIONS_OPEN } from "./deletions-open";
import { deleteLinkLetter } from "./letters";
import { Mail } from "./mail";
import { Outside, type Meta } from "./platforms";
import { load, save } from "./store";

const DAY = 24;
const HOURLY = 5;
const MINUTE = 60_000;
const NOT_HERE = "We couldn’t find that request.";
/** No letters or numbers that look alike, because people read these out. */
const LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const newCode = () => Array.from({ length: 12 }, () => LETTERS[randomInt(LETTERS.length)]).join("");

const SHOW = `code, came_from as "from", status, asked_at as "askedAt", done_at as "doneAt"`;
const SORT = { newest: "asked_at desc", oldest: "asked_at" };

type Row = { code: string; came_from: DeletionFrom; status: Request["status"]; email: string | null; person_id: string | null; before: Date | null };
/** Tells a platform we are done with an account. Only after everything is saved, and it may fail. */
type After = (() => Promise<unknown>)[];

@Injectable()
export class Deletions {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(CONFIG) private readonly config: Config,
    @Inject(Mail) private readonly mail: Mail,
    @Inject(Auth) private readonly auth: Auth,
    @Inject(Outside) private readonly outside: Outside,
    @Inject(Accounts) private readonly accounts: Accounts,
  ) {}

  /* ── Asking ── */

  /** Answers before the work is done, and always the same, so nobody learns which emails have accounts. */
  ask(input: unknown) {
    const { email } = read(forgotSchema, input);
    this.prepare(email).catch((e: unknown) => console.error("A deletion link could not be prepared:", e instanceof Error ? e.message : e));
  }
  private async prepare(email: string) {
    const token = randomBytes(32).toString("base64url");
    const made = await this.db.system(async (tx) => {
      // Someone we removed can ask too: their records are still here.
      const { rows } = await tx.query<{ id: string; name: string }>("select id, name from users where email = $1 and role = 'owner' order by removed_at desc nulls first for update", [email]);
      const user = rows[0];
      if (!user) return null;
      const sent = await tx.query<{ n: number }>("select count(*)::int as n from emails where user_id = any($1) and kind = 'delete_link' and at > now() - interval '1 hour'", [rows.map((r) => r.id)]);
      if (sent.rows[0]!.n >= HOURLY) return null;
      // Links nobody used. One our email didn't carry stays until an admin has dealt with it.
      await tx.query("delete from deletion_requests where status = 'asked' and came_from = 'form' and emailed and asked_at < now() - interval '30 days'");
      const old = await tx.query<{ code: string }>("select code from deletion_requests where email = $1 and status = 'asked' and came_from = 'form'", [email]);
      const code = old.rows[0]?.code ?? newCode();
      await tx.query(
        `insert into deletion_requests (code, came_from, email, link_hash, link_until, emailed) values ($1, 'form', $2, $3, now() + make_interval(hours => $4), false)
         on conflict (code) do update set link_hash = excluded.link_hash, link_until = excluded.link_until, emailed = false, asked_at = now()`,
        [code, email, hash(token), DAY],
      );
      return { user, code };
    });
    if (!made) return;
    // After the #, so the browser never sends it to a server or writes it in a log.
    const letter = deleteLinkLetter(this.config.WEB_URL, made.user.name, `${this.config.WEB_URL}/delete-my-data/confirm#${token}`);
    if ((await this.mail.send(made.user.id, email, "delete_link", letter)) === "sent") await this.db.pool.query("update deletion_requests set emailed = true where code = $1 and link_hash = $2", [made.code, hash(token)]);
  }

  /** They opened the link and said yes. */
  async confirm(input: unknown) {
    const { token } = read(deletionLinkSchema, input);
    return this.settled(async (tx, after) => {
      const { rows } = await tx.query<Row & { late: boolean }>("select *, link_until < now() as late from deletion_requests where link_hash = $1 for update", [hash(token)]);
      const row = rows[0];
      if (!row || (row.status === "asked" && row.late)) throw new No(410, "This link has run out. Ask for a new one.");
      if (row.status === "asked") await this.settle(tx, row, after);
      return { code: row.code };
    });
  }

  /** From inside: the password shows it is them. */
  async mine(me: Person, input: unknown) {
    const { password } = read(deleteMineSchema, input);
    const demo = !me.email;
    if (!demo) await this.auth.own(me, password);
    return this.settled(async (tx, after) => {
      const code = newCode();
      if (demo) await tx.query("delete from deletion_requests where demo and asked_at < now() - interval '1 day'");
      const gone = await this.erase(tx, me.businessId!, after);
      await tx.query("insert into deletion_requests (code, came_from, status, demo, done_at) values ($1, 'account', $2, $3, now())", [code, gone ? "done" : "nothing", demo]);
      // A link they asked for earlier has nothing left to do, and their email isn't kept with it.
      if (!demo) await tx.query("update deletion_requests set status = 'done', done_at = now(), email = null where email = $1 and status = 'asked'", [me.email]);
      return { code };
    });
  }

  /** Instagram or Facebook passing on a request. The answer is in the shape Meta asks for. */
  async fromMeta(input: string, body: unknown) {
    const platform = read(z.enum(["instagram", "facebook"]), input);
    const { signed } = read(z.object({ signed: z.string().max(4000) }), body);
    const said = this.outside.signedBy(platform, signed);
    if (!said) throw new No(400, "This isn’t signed by Meta.");
    const made = await this.db.pool.query<{ code: string }>(
      "insert into deletion_requests (code, came_from, person_id, before, signed_hash) values ($1, $2, $3, $4, $5) on conflict (signed_hash) do nothing returning code",
      [newCode(), platform, said.person, said.at, hash(signed)],
    );
    const code = made.rows[0]?.code ?? (await this.db.pool.query<{ code: string }>("select code from deletion_requests where signed_hash = $1", [hash(signed)])).rows[0]!.code;
    // It is written down by now, so a problem here is ours to finish and not theirs to send again.
    await this.finish(code).catch((e: unknown) => console.error(`Deletion ${code} needs an admin:`, e instanceof Error ? e.message : e));
    return { url: `${this.config.WEB_URL}/delete-my-data/${code}`, confirmation_code: code };
  }
  private finish(code: string, more?: (tx: Tx) => Promise<unknown>) {
    return this.settled(async (tx, after) => {
      const { rows } = await tx.query<Row>("select * from deletion_requests where code = $1 for update", [code]);
      if (!rows[0]) throw new No(404, NOT_HERE);
      if (rows[0].status !== "asked") return false;
      await this.settle(tx, rows[0], after);
      await more?.(tx);
      return true;
    });
  }

  async look(input: string): Promise<Request> {
    const code = deletionCode.safeParse(input.toUpperCase());
    const { rows } = code.success ? await this.db.pool.query<Request>(`select ${SHOW} from deletion_requests where code = $1`, [code.data]) : { rows: [] };
    if (!rows[0]) throw new No(404, NOT_HERE);
    return rows[0];
  }

  /* ── Deleting ── */

  private async settled<T>(work: (tx: Tx, after: After) => Promise<T>): Promise<T> {
    const after: After = [];
    const done = await this.db.system((tx) => work(tx, after));
    for (const tell of after) void tell().catch(() => console.error("TikTok wasn’t told about a deletion"));
    return done;
  }

  private async settle(tx: Tx, row: Row, after: After) {
    let found = false;
    if (row.came_from === "form") {
      const { rows } = await tx.query<{ id: string }>("select distinct business_id as id from users where email = $1 and role = 'owner' order by 1", [row.email]);
      for (const { id } of rows) found = (await this.erase(tx, id, after)) || found;
    } else found = await this.release(tx, row.came_from as Meta, row.person_id!, row.before!);
    await tx.query("update deletion_requests set status = $2, done_at = now(), email = null, person_id = null where code = $1", [row.code, found ? "done" : "nothing"]);
  }

  /** The business, its owner and everything they made. What the writing cost stays, without saying whose it was. */
  private async erase(tx: Tx, id: string, after: After) {
    const found = await tx.query("select from businesses where id = $1 for update", [id]);
    if (!found.rowCount) return false;
    const { rows } = await tx.query<{ token: Buffer }>("select token from connections where business_id = $1 and platform = 'tiktok' and token is not null", [id]);
    for (const { token } of rows) after.push(async () => this.outside.revoke("tiktok", this.accounts.unlock(id, "tiktok", token)));
    await tx.query("update uses set result = null, problem = case when problem is not null then 'A business that has been deleted' end where business_id = $1", [id]);
    await tx.query("delete from businesses where id = $1", [id]);
    return true;
  }

  /** Everything that came from one person's Instagram or Facebook. The business itself, and the words of its posts, are not theirs. */
  private async release(tx: Tx, platform: Meta, person: string, before: Date) {
    // Which of Instagram's two numbers for an account its request carries isn't written down anywhere, so either one counts.
    const { rows } = await tx.query<{ id: string }>(
      `select business_id as id from connections where platform = $1 and (person_id = $2 or (platform = 'instagram' and outside_id = $2)) and connected_at < $3::timestamptz + interval '1 second' order by 1`,
      [platform, person, before],
    );
    for (const { id } of rows) {
      const name = PLATFORM_NAME[platform];
      const now = new Date();
      // null when an admin removed the business. The connection still goes.
      const ws = await load(tx, id, { writing: false, open: [] }, true);
      if (ws) {
        let next = accountOff(ws, platform, now, `10rota was removed on ${name}, so it won’t go there`);
        // One on its way right now may be out. The owner is asked, and whoever was sending it loses hold of it.
        for (const s of next.sends) if (s.platform === platform && s.status === "sending") next = changeSends(next, s.post, (x) => (x.id === s.id ? { status: "unsure", why: "unsure", at: now.toISOString() } : null), now, `We couldn’t tell if it went out on ${name}`);
        await save(tx, id, ws, { ...next, rev: ws.rev + 1 });
      }
      await tx.query("delete from connections where business_id = $1 and platform = $2", [id, platform]);
      await forget(tx, id, platform);
      await tx.query("insert into events (business_id, action, target, said) values ($1, 'account.removed', $2, '')", [id, platform]);
    }
    return rows.length > 0;
  }

  /* ── The admin's side ── */

  async list(input: unknown): Promise<DeletionPage> {
    const { search, filter, sort, page } = read(deletionQuery, input);
    const from = `from deletion_requests where ${filter === "look" ? DELETIONS_OPEN : "not demo"} and (code ilike $1 or coalesce(email, '') ilike $1)`;
    const total = await this.db.pool.query<{ n: number }>(`select count(*)::int as n ${from}`, [like(search)]);
    const { rows } = await this.db.pool.query<DeletionRow>(`select ${SHOW}, email as who, emailed ${from} order by ${SORT[sort]}, code limit $2 offset $3`, [like(search), ADMIN_PAGE, (page - 1) * ADMIN_PAGE]);
    return paged(rows, total.rows[0]!.n, page);
  }

  async act(admin: Person, body: unknown): Promise<{ said: string }> {
    const { type, code } = read(deletionActionSchema, body);
    if (type === "delete") {
      if (!(await this.finish(code, (tx) => note(tx, admin, null, `Deleted what request ${code} asked for`)))) throw new No(409, "This one is already settled.");
      return { said: "Deleted." };
    }
    await this.db.system(async (tx) => {
      const { rows } = await tx.query<Row>("select * from deletion_requests where code = $1 for update", [code]);
      if (!rows[0]) throw new No(404, NOT_HERE);
      if (rows[0].status !== "asked") throw new No(409, "This one is already settled.");
      // Meta has already checked who is asking, so there is no reason to say no.
      if (rows[0].came_from !== "form") throw new No(409, `${PLATFORM_NAME[rows[0].came_from as Meta]} has checked who this is, so it has to be deleted.`);
      await tx.query("update deletion_requests set status = 'refused', done_at = now(), email = null where code = $1", [code]);
      await note(tx, admin, null, `Turned down deletion request ${code}`);
    });
    return { said: "Turned down." };
  }
}

@Controller("deletion")
export class DeletionController {
  constructor(@Inject(Deletions) private readonly deletions: Deletions) {}

  @For("public")
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  @HttpCode(204)
  @Post("ask")
  ask(@Body() body: unknown) {
    return this.deletions.ask(body);
  }
  @For("public")
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  @HttpCode(200)
  @Post("confirm")
  confirm(@Body() body: unknown) {
    return this.deletions.confirm(body);
  }
  @For("owner")
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  @HttpCode(200)
  @Post("mine")
  mine(@Me() me: Person, @Body() body: unknown) {
    return this.deletions.mine(me, body);
  }
  @For("public")
  @HttpCode(200)
  @Post("from/:platform")
  fromMeta(@Param("platform") platform: string, @Body() body: unknown) {
    return this.deletions.fromMeta(platform, body);
  }
  @For("public")
  @Throttle({ default: { limit: 30, ttl: MINUTE } })
  @Get("request/:code")
  look(@Param("code") code: string) {
    return this.deletions.look(code);
  }
}

@For("admin")
@Controller("admin/deletions")
export class DeletionAdminController {
  constructor(@Inject(Deletions) private readonly deletions: Deletions) {}
  @Get()
  list(@Query() query: unknown) {
    return this.deletions.list(query);
  }
  @HttpCode(200)
  @Post()
  act(@Me() me: Person, @Body() body: unknown) {
    return this.deletions.act(me, body);
  }
}
