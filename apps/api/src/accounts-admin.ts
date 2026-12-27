import { Body, Controller, Get, HttpCode, Inject, Injectable, Post, Query } from "@nestjs/common";
import { ADMIN_PAGE, PLATFORMS, PLATFORM_NAME, accountActionSchema, accountQuery, act, changeSends, platformSchema, sendsOf, type AccountRow, type AccountsReport, type Platform, type PlatformState } from "@10rota/shared";
import { z } from "zod";
import { ACCOUNTS, LOOK } from "./accounts-look";
import { like, note, paged } from "./admin";
import { Db, type Tx } from "./db";
import { For, Me, No, read, type Person } from "./http";
import { Outside } from "./platforms";
import { Sender } from "./sender";
import { load, save } from "./store";

const SORT = { newest: "at desc", name: "lower(business)" };
const NOT_HERE = "This isn’t here any more. Refresh the page.";
const rowId = z.string().transform((id, ctx) => {
  const [kind, business, platform, post] = id.split(":");
  const found = z.object({ kind: z.enum(["a", "s"]), business: z.uuid(), platform: platformSchema, post: z.string().max(40).optional() }).safeParse({ kind, business, platform, post });
  if (found.success && (found.data.kind === "a") === !found.data.post) return found.data;
  ctx.addIssue(NOT_HERE);
  return z.NEVER;
});

/** The admin's view of connected accounts: which are signed out, which posts didn't go, and what can be done. Never the words. */
@Injectable()
export class AccountsAdmin {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(Outside) private readonly outside: Outside,
    @Inject(Sender) private readonly sender: Sender,
  ) {}

  async report(input: unknown): Promise<AccountsReport> {
    const { search, filter, sort, page } = read(accountQuery, input);
    const on = await this.db.pool.query<{ sending: Record<Platform, boolean> }>("select sending from settings");
    const counts = await this.db.pool.query<{ platform: Platform; n: number }>(
      "select c.platform, count(*)::int as n from connections c join businesses b on b.id = c.business_id where not b.demo and b.removed_at is null and c.status = 'on' group by c.platform",
    );
    const state = (p: Platform): PlatformState => (!this.outside.ready.includes(p) ? "no_keys" : on.rows[0]!.sending[p] ? "on" : "off");
    const from = `from (${filter === "look" ? LOOK : ACCOUNTS}) k where business ilike $1 or name ilike $1`;
    const total = await this.db.pool.query<{ n: number }>(`select count(*)::int as n ${from}`, [like(search)]);
    const { rows } = await this.db.pool.query<AccountRow>(`select * ${from} order by ${SORT[sort]}, id limit $2 offset $3`, [like(search), ADMIN_PAGE, (page - 1) * ADMIN_PAGE]);
    return { platforms: PLATFORMS.map((platform) => ({ platform, state: state(platform), connected: counts.rows.find((c) => c.platform === platform)?.n ?? 0 })), list: paged(rows, total.rows[0]!.n, page) };
  }

  async act(admin: Person, body: unknown): Promise<{ said: string }> {
    const action = read(accountActionSchema, body);
    if (action.type === "switch") return this.switch(admin, action.platform, action.on);
    const row = read(rowId, action.id);
    const name = PLATFORM_NAME[row.platform];
    if (action.type === "email") {
      const { rows } = await this.db.pool.query<{ status: string }>("select c.status from connections c join businesses b on b.id = c.business_id where c.business_id = $1 and c.platform = $2 and not b.demo and b.removed_at is null", [row.business, row.platform]);
      if (!rows[0]) throw new No(404, NOT_HERE);
      if (rows[0].status === "on") throw new No(409, "They’ve connected it again.");
      if (!(await this.sender.accountOut(row.business, row.platform))) throw new No(409, "They were emailed less than a day ago.");
      await this.db.system((tx) => note(tx, admin, row.business, `Emailed them that ${name} signed them out`));
      return { said: "Email sent." };
    }
    const post = row.post;
    if (!post) throw new No(404, NOT_HERE);
    await this.db.system(async (tx) => {
      const ws = await load(tx, row.business, { writing: false, open: [] }, true);
      const send = ws && !ws.demo && sendsOf(ws, post).find((s) => s.platform === row.platform);
      if (!send) throw new No(404, NOT_HERE);
      if (action.type === "again") {
        // Only what clearly didn't go. The owner's approval still stands: these are the same words.
        if (send.status !== "failed") throw new No(409, "This one doesn’t need sending again.");
        const next = act(ws, { type: "post.retry", id: post, platform: row.platform }, new Date());
        if (!next.ok) throw new No(422, next.error);
        await save(tx, row.business, ws, { ...next.ws, rev: ws.rev + 1 });
        return note(tx, admin, row.business, `Sent a post to ${name} again`);
      }
      if (send.status !== "unsure") throw new No(409, "This one is already settled.");
      await this.check(tx, row.business, post, row.platform);
      await save(tx, row.business, ws, { ...changeSends(ws, post, (s) => (s.id === send.id ? { status: "sending", why: null } : null), new Date()), rev: ws.rev + 1 });
      return note(tx, admin, row.business, `Checked if a post went out on ${name}`);
    });
    this.sender.nudge();
    return { said: action.type === "again" ? "Sending it now." : "Checking now. Look again in a minute." };
  }

  /** Has the sender look at what is really there. The first look settles it. */
  private async check(tx: Tx, business: string, post: string, platform: Platform) {
    const { rowCount } = await tx.query("update sends set tries = 3 where business_id = $1 and post_id = $2 and platform = $3 and (outside_id is not null or platform = 'facebook')", [business, post, platform]);
    if (!rowCount) throw new No(409, `${PLATFORM_NAME[platform]} can’t tell us about this one. The owner has to look there.`);
  }

  private switch(admin: Person, platform: Platform, on: boolean) {
    const name = PLATFORM_NAME[platform];
    if (on && !this.outside.ready.includes(platform)) throw new No(409, `${name}’s keys aren’t on the server yet.`);
    return this.db.system(async (tx) => {
      const old = (await tx.query<{ sending: Record<Platform, boolean> }>("select sending from settings for update")).rows[0]!.sending;
      if (old[platform] === on) return { said: "No changes to save." };
      await tx.query("update settings set sending = $1", [{ ...old, [platform]: on }]);
      await note(tx, admin, null, on ? `Switched on posting to ${name}` : `Switched off posting to ${name}`);
      return { said: on ? `Posting to ${name} is on.` : `Posting to ${name} is off.` };
    });
  }
}

@For("admin")
@Controller("admin/accounts")
export class AccountsAdminController {
  constructor(@Inject(AccountsAdmin) private readonly accounts: AccountsAdmin) {}
  @Get()
  report(@Query() query: unknown) {
    return this.accounts.report(query);
  }
  @HttpCode(200)
  @Post()
  act(@Me() me: Person, @Body() body: unknown) {
    return this.accounts.act(me, body);
  }
}
