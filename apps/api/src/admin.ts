import { Body, Controller, Get, HttpCode, Inject, Injectable, Param, Post, Query } from "@nestjs/common";
import {
  ADMIN_PAGE,
  DID,
  DID_ALSO,
  DID_BEFORE,
  PLATFORMS,
  QUALITY,
  adminActionSchema,
  businessQuery,
  historyQuery,
  settingsSchema,
  writingQuery,
  writingSchema,
  type BusinessDetail,
  type BusinessFilter,
  type BusinessRow,
  type EmailRow,
  type HistoryRow,
  type Overview,
  type Page,
  type Settings,
  type Writing,
  type WritingReport,
  type WritingRow,
} from "@10rota/shared";
import { z } from "zod";
import { LOOK_COUNT } from "./accounts-look";
import { forget } from "./accounts";
import { Auth, passwordLink } from "./auth";
import { Budget, SINCE, SPENT } from "./budget";
import { CONFIG, type Config } from "./config";
import { Db, type Tx } from "./db";
import { DELETIONS_OPEN } from "./deletions-open";
import { For, Me, No, read, type Person } from "./http";

const USED = "(select count(*)::int from posts p where p.business_id = b.id and p.status in ('approved','sent','published','failed'))";
/** Real businesses only. Samples are counted on the overview and never listed. */
const FROM = "from businesses b join users u on u.business_id = b.id where not b.demo";
const EMAIL_FAILED = "exists (select from emails e where e.user_id = u.id and e.status = 'failed' and e.id = (select max(id) from emails where user_id = u.id))";
const ROW = `b.id, b.name, b.kind, u.name as person, u.email, u.verified_at is not null as confirmed, b.goal is not null as introduced, b.created_at as joined, b.seen_at as seen,
  b.stopped_at is not null as stopped, b.removed_at is not null as removed, b.free_posts as "freePosts", ${USED} as approved,
  (select count(*)::int from posts p where p.business_id = b.id) as posts,
  (select count(*)::int from leads l where l.business_id = b.id) as leads,
  b.sales_waiting_at as "waitingSince", b.sales_contacted_at is not null as contacted, u.forgot_at is not null as "forgotPassword",
  array(select c.platform from connections c where c.business_id = b.id and c.status = 'on' order by c.platform) as accounts`;
const HERE = "b.removed_at is null";
const ONLY: Record<BusinessFilter, string> = {
  all: HERE,
  new: `${HERE} and b.created_at > now() - interval '7 days'`,
  waiting: `${HERE} and b.sales_waiting_at is not null`,
  used_up: `${HERE} and ${USED} >= b.free_posts`,
  unconfirmed: `${HERE} and u.verified_at is null`,
  halfway: `${HERE} and b.goal is null`,
  emails: `${HERE} and ${EMAIL_FAILED}`,
  password: `${HERE} and u.forgot_at is not null`,
  stopped: `${HERE} and b.stopped_at is not null`,
  removed: "b.removed_at is not null",
};
const SORT = { newest: "b.created_at desc", oldest: "b.created_at", name: "lower(b.name)", seen: "b.seen_at desc" };
const WRITING_SORT = { spent: "spent desc", posts: "posts desc", name: "lower(name)" };
const HISTORY = `h.id::text, h.at, u.email as who, b.name as business, h.text
  from admin_history h join users u on u.id = h.admin_id left join businesses b on b.id = h.business_id`;
/** Someone searching for "50%" means those characters, not "50 and anything". */
export const like = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;
export const paged = <T>(items: T[], total: number, page: number): Page<T> => ({ items, total, page, pageSize: ADMIN_PAGE, totalPages: Math.max(1, Math.ceil(total / ADMIN_PAGE)) });

/** Every change an admin makes is written down with it, in the same transaction. */
export const note = (tx: Tx, admin: Person, businessId: string | null, text: string) =>
  tx.query("insert into admin_history (admin_id, business_id, text) values ($1, $2, $3)", [admin.id, businessId, text]);

@Injectable()
export class Admin {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(CONFIG) private readonly config: Config,
    @Inject(Auth) private readonly auth: Auth,
    @Inject(Budget) private readonly budget: Budget,
  ) {}

  async overview(): Promise<Overview> {
    const { rows } = await this.db.pool.query(
      `select count(*) filter (where ${HERE})::int as businesses,
         count(*) filter (where ${ONLY.new})::int as "thisWeek",
         count(*) filter (where ${HERE} and b.seen_at > now() - interval '7 days')::int as "hereThisWeek",
         coalesce(sum(${USED}) filter (where ${HERE}), 0)::int as approved,
         count(*) filter (where ${ONLY.waiting} and b.sales_contacted_at is null)::int as waiting,
         count(*) filter (where ${ONLY.password})::int as password,
         count(*) filter (where ${ONLY.used_up})::int as used_up,
         count(*) filter (where ${ONLY.emails})::int as emails,
         (${LOOK_COUNT}) as accounts,
         (select count(*)::int from deletion_requests where ${DELETIONS_OPEN}) as deletions,
         (select count(*)::int from uses where status = 'failed' and kind <> 'photo' and at > now() - interval '1 day') as unwritten,
         (select count(*)::int from businesses d where d.demo and d.created_at > now() - interval '1 day') as "samplesToday"
       ${FROM}`,
    );
    const { deletions, accounts, waiting, password, used_up, emails, unwritten, ...rest } = rows[0];
    return { ...rest, emailsOn: !!this.config.RESEND_API_KEY, writing: await this.budget.state(), attention: { deletions, accounts, unwritten, waiting, password, used_up, emails } };
  }

  async businesses(input: unknown): Promise<Page<BusinessRow>> {
    const { search, filter, sort, page } = read(businessQuery, input);
    const where = `${FROM} and ${ONLY[filter]} and (b.name ilike $1 or u.name ilike $1 or u.email ilike $1)`;
    const total = await this.db.pool.query<{ n: number }>(`select count(*)::int as n ${where}`, [like(search)]);
    const { rows } = await this.db.pool.query<BusinessRow>(`select ${ROW} ${where} order by ${SORT[sort]}, b.id limit $2 offset $3`, [like(search), ADMIN_PAGE, (page - 1) * ADMIN_PAGE]);
    return paged(rows, total.rows[0]!.n, page);
  }

  async business(input: string): Promise<BusinessDetail> {
    const id = z.uuid().safeParse(input);
    const { rows } = id.success ? await this.db.pool.query<BusinessRow>(`select ${ROW} ${FROM} and b.id = $1`, [id.data]) : { rows: [] };
    if (!rows[0]) throw new No(404, "This business isn’t here.");
    const activity = await this.db.pool.query("select at, action from events where business_id = $1 and action <> all($2) order by id desc limit 20", [
      rows[0].id,
      Object.entries({ ...DID, ...DID_ALSO }).flatMap(([action, words]) => (words ? [] : [action])),
    ]);
    const history = await this.db.pool.query<HistoryRow>(`select ${HISTORY} where h.business_id = $1 order by h.id desc limit 20`, [rows[0].id]);
    const emails = await this.db.pool.query<EmailRow>("select e.at, e.kind, e.status from emails e join users u on u.id = e.user_id where u.business_id = $1 order by e.id desc limit 10", [rows[0].id]);
    return { ...rows[0], activity: activity.rows.map((e) => ({ at: e.at, text: DID[e.action as keyof typeof DID] ?? DID_ALSO[e.action] ?? DID_BEFORE[e.action] ?? e.action })), history: history.rows, emails: emails.rows };
  }

  async change(admin: Person, input: string, body: unknown): Promise<{ said: string; link?: string }> {
    const action = read(adminActionSchema, body);
    const id = read(z.uuid("This business isn’t here."), input);
    if (action.type === "confirm_email") return this.sendCode(admin, id);
    return this.db.system(async (tx) => {
      const { rows } = await tx.query(
        `select b.free_posts, b.stopped_at, b.removed_at, b.sales_waiting_at, b.sales_contacted_at, u.id as user_id ${FROM} and b.id = $1 for update of b, u`,
        [id],
      );
      const b = rows[0];
      if (!b) throw new No(404, "This business isn’t here.");
      if (b.removed_at) throw new No(409, "This business has been removed.");
      const set = (sql: string, ...more: unknown[]) => tx.query(`update businesses set rev = rev + 1, ${sql} where id = $1`, [id, ...more]);
      const done = async (text: string, said: string) => {
        await note(tx, admin, id, text);
        return { said };
      };
      switch (action.type) {
        case "free_posts":
          if (b.free_posts === action.value) return { said: "No changes to save." };
          await set("free_posts = $2", action.value);
          return done(`Changed free posts from ${b.free_posts} to ${action.value}`, "Free posts changed.");
        case "stop":
          if (b.stopped_at) return { said: "Already stopped." };
          await set("stopped_at = now()");
          return done("Stopped the account", "Account stopped.");
        case "open":
          if (!b.stopped_at) return { said: "Already working." };
          await set("stopped_at = null");
          return done("Started the account again", "Account started again.");
        case "contacted":
          if (!b.sales_waiting_at) throw new No(409, "This business isn’t on the waiting list.");
          if (b.sales_contacted_at) return { said: "Already marked." };
          await set("sales_contacted_at = now()");
          return done("Marked as contacted about the sales manager", "Marked as contacted.");
        case "password_link": {
          const link = await passwordLink(tx, b.user_id, this.config.WEB_URL);
          await tx.query("update users set forgot_at = null where id = $1", [b.user_id]);
          return { ...(await done("Made a new password link", "Link ready. It works once, for 24 hours.")), link };
        }
        case "remove":
          await set("removed_at = now()");
          await tx.query("update users set removed_at = now() where id = $1", [b.user_id]);
          await tx.query("delete from sessions where user_id = $1", [b.user_id]);
          // Nothing of theirs can be posted again, so their accounts' keys are not kept.
          await tx.query("delete from connections where business_id = $1", [id]);
          for (const p of PLATFORMS) await forget(tx, id, p);
          return done("Removed the business", "Business removed.");
      }
    });
  }

  /** Sends the owner a new code. It goes out after the note about it is saved. */
  private async sendCode(admin: Person, id: string) {
    const user = await this.db.system(async (tx) => {
      const { rows } = await tx.query<{ id: string; verified: boolean }>(`select u.id, u.verified_at is not null as verified ${FROM} and b.id = $1 and ${HERE}`, [id]);
      if (!rows[0]) throw new No(404, "This business isn’t here.");
      if (rows[0].verified) throw new No(409, "Their email is already confirmed.");
      await note(tx, admin, id, "Sent a new code to confirm their email");
      return rows[0];
    });
    await this.auth.sendCode(user.id);
    return { said: "Code sent." };
  }

  async history(input: unknown): Promise<Page<HistoryRow>> {
    const { search, page } = read(historyQuery, input);
    const where = "where h.text ilike $1 or b.name ilike $1 or u.email ilike $1";
    const total = await this.db.pool.query<{ n: number }>(
      `select count(*)::int as n from admin_history h join users u on u.id = h.admin_id left join businesses b on b.id = h.business_id ${where}`,
      [like(search)],
    );
    const { rows } = await this.db.pool.query<HistoryRow>(`select ${HISTORY} ${where} order by h.id desc limit $2 offset $3`, [like(search), ADMIN_PAGE, (page - 1) * ADMIN_PAGE]);
    return paged(rows, total.rows[0]!.n, page);
  }

  async settings(): Promise<Settings> {
    const { rows } = await this.db.pool.query<Settings>('select free_posts as "freePosts", sign_ups_open as "signUpsOpen" from settings');
    return rows[0]!;
  }

  async saveSettings(admin: Person, input: unknown) {
    const next = read(settingsSchema, input);
    return this.db.system(async (tx) => {
      const old = (await tx.query("select * from settings for update")).rows[0];
      await tx.query("update settings set free_posts = $1, sign_ups_open = $2", [next.freePosts, next.signUpsOpen]);
      if (old.free_posts !== next.freePosts) await note(tx, admin, null, `Changed free posts for new businesses from ${old.free_posts} to ${next.freePosts}`);
      if (old.sign_ups_open !== next.signUpsOpen) await note(tx, admin, null, next.signUpsOpen ? "Opened sign-ups" : "Closed sign-ups");
      return { said: "Settings saved." };
    });
  }

  /** This month's writing: how much, by whom and for how much. Never the words. */
  async writing(input: unknown): Promise<WritingReport> {
    const { search, sort, page } = read(writingQuery, input);
    const now = await this.db.pool.query<Writing>(`select writing_on as on, writing_quality as quality, writing_cents / 100.0::float8 as monthly, asks_a_day as "asksADay" from settings`);
    const sums = await this.db.pool.query<Pick<WritingReport, "spent" | "posts" | "changes" | "businesses" | "failed">>(
      `select ${SPENT} as spent, coalesce(sum(posts), 0)::int as posts, count(*) filter (where kind = 'change' and status = 'done')::int as changes,
         count(distinct business_id) filter (where status = 'done')::int as businesses, count(*) filter (where status = 'failed' and kind <> 'photo')::int as failed
       from uses where at >= ${SINCE("month")}`,
    );
    const last = await this.db.pool.query<{ at: string; text: string }>("select at, problem as text from uses where status = 'failed' and at > now() - interval '7 days' order by id desc limit 1");
    const each = `select b.id, b.name, sum(s.posts)::int as posts, count(*) filter (where s.kind = 'change' and s.status = 'done')::int as changes,
        count(*) filter (where s.kind <> 'photo')::int as asks, sum(s.cost)::float8 as spent
      from uses s join businesses b on b.id = s.business_id where s.at >= ${SINCE("month")} and b.name ilike $1 group by b.id`;
    const total = await this.db.pool.query<{ n: number }>(`select count(*)::int as n from (${each}) x`, [like(search)]);
    const { rows } = await this.db.pool.query<WritingRow>(`select * from (${each}) x order by ${WRITING_SORT[sort]}, id limit $2 offset $3`, [like(search), ADMIN_PAGE, (page - 1) * ADMIN_PAGE]);
    return { settings: now.rows[0]!, state: await this.budget.state(), ...sums.rows[0]!, lastProblem: last.rows[0] ?? null, list: paged(rows, total.rows[0]!.n, page) };
  }

  async saveWriting(admin: Person, input: unknown) {
    const next = read(writingSchema, input);
    const cents = Math.round(next.monthly * 100);
    const money = (c: number) => `$${c % 100 ? (c / 100).toFixed(2) : c / 100}`;
    return this.db.system(async (tx) => {
      const old = (await tx.query("select * from settings for update")).rows[0];
      await tx.query("update settings set writing_on = $1, writing_quality = $2, writing_cents = $3, asks_a_day = $4", [next.on, next.quality, cents, next.asksADay]);
      if (old.writing_on !== next.on) await note(tx, admin, null, next.on ? "Switched writing on" : "Switched writing off");
      if (old.writing_quality !== next.quality) await note(tx, admin, null, `Changed writing quality from ${QUALITY[old.writing_quality as Writing["quality"]].name} to ${QUALITY[next.quality].name}`);
      if (old.writing_cents !== cents) await note(tx, admin, null, `Changed the most to spend a month from ${money(old.writing_cents)} to ${money(cents)}`);
      if (old.asks_a_day !== next.asksADay) await note(tx, admin, null, `Changed asks a day from ${old.asks_a_day} to ${next.asksADay}`);
      return { said: "Saved." };
    });
  }
}

/** What the public site may know: how many free posts a new business gets, and whether it can join. */
@For("public")
@Controller("offer")
export class OfferController {
  constructor(@Inject(Admin) private readonly admin: Admin) {}
  @Get()
  offer() {
    return this.admin.settings();
  }
}

@For("admin")
@Controller("admin")
export class AdminController {
  constructor(@Inject(Admin) private readonly admin: Admin) {}

  @Get("overview")
  overview() {
    return this.admin.overview();
  }
  @Get("businesses")
  businesses(@Query() query: unknown) {
    return this.admin.businesses(query);
  }
  @Get("businesses/:id")
  business(@Param("id") id: string) {
    return this.admin.business(id);
  }
  @HttpCode(200)
  @Post("businesses/:id")
  change(@Me() me: Person, @Param("id") id: string, @Body() body: unknown) {
    return this.admin.change(me, id, body);
  }
  @Get("history")
  history(@Query() query: unknown) {
    return this.admin.history(query);
  }
  @Get("settings")
  settings() {
    return this.admin.settings();
  }
  @Get("writing")
  writing(@Query() query: unknown) {
    return this.admin.writing(query);
  }
  @HttpCode(200)
  @Post("writing")
  saveWriting(@Me() me: Person, @Body() body: unknown) {
    return this.admin.saveWriting(me, body);
  }
  @HttpCode(200)
  @Post("settings")
  saveSettings(@Me() me: Person, @Body() body: unknown) {
    return this.admin.saveSettings(me, body);
  }
}
