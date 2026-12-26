import { Inject, Injectable } from "@nestjs/common";
import { showSpent, type Quality, type WritingState } from "@10rota/shared";
import { MODEL } from "./claude";
import { CONFIG, type Config } from "./config";
import { Db } from "./db";
import { No, type Person } from "./http";
import { writingLimitLetter } from "./letters";
import { Mail } from "./mail";

/* What the writing may cost. Each request sets aside more than it usually costs before anything is asked, and the real
   cost takes its place afterwards. So the month's limit holds even when many people ask at once. A rare request that has to be
   written twice can pass it by a few cents. */

export type Kind = "change" | "next" | "chat" | "site" | "photo";
export type Use = { id: string; model: string };
type Kept = { status: "going" | "done" | "failed"; result: { said: string; facts?: string[] } | null; stale: boolean };

/** In millionths of a dollar. Reading a website takes the most, because the pages are read too. */
const MOST: Record<Kind, number> = { change: 60_000, next: 60_000, chat: 60_000, site: 150_000, photo: 20_000 };
const PHOTOS_A_DAY = 60;
/** Something still going after this was cut off. What it set aside stays spent, since we can't know. */
const STALE = "interval '2 minutes'";
/** The start of today, or this month, where the businesses are. */
export const SINCE = (part: "day" | "month") => `date_trunc('${part}', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos'`;
export const SPENT = `(select coalesce(sum(cost), 0)::float8 from uses where at >= ${SINCE("month")})`;

@Injectable()
export class Budget {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(CONFIG) private readonly config: Config,
    @Inject(Mail) private readonly mail: Mail,
  ) {}

  async state(): Promise<WritingState> {
    if (!this.config.ANTHROPIC_API_KEY) return "no_key";
    const { rows } = await this.db.pool.query<{ on: boolean; full: boolean }>(`select writing_on as on, ${SPENT} + ${MOST.change} > writing_cents * 10000 as full from settings`);
    return !rows[0]!.on ? "off" : rows[0]!.full ? "limit" : "on";
  }
  async open() {
    return (await this.state()) === "on";
  }

  /** What this request did the first time, if it has been here before. */
  async before(person: Person, key: string): Promise<Kept | undefined> {
    const { rows } = await this.db.pool.query<Kept>(`select status, result, at < now() - ${STALE} as stale from uses where business_id = $1 and key = $2`, [person.businessId, key]);
    return rows[0];
  }

  /** Sets money aside, or says why not. A business asks for one thing at a time, beside the next post being written. Everyone waits their turn here for a moment, so the sums are always right. */
  async claim(businessId: string, key: string, kind: Kind, staff: string): Promise<Use> {
    if (!this.config.ANTHROPIC_API_KEY) throw new No(409, `${staff} can’t write yet.`);
    return this.db.system(async (tx) => {
      await tx.query("select pg_advisory_xact_lock(7082)");
      const { rows } = await tx.query<{ on: boolean; quality: Quality; cents: number; asks: number; spent: number; today: number; going: boolean }>(
        `select writing_on as on, writing_quality as quality, writing_cents as cents, asks_a_day as asks, ${SPENT} as spent,
           (select count(*)::int from uses where business_id = $1 and at >= ${SINCE("day")} and (kind = 'photo') = $2 and not (status = 'failed' and cost = 0)) as today,
           exists (select from uses where business_id = $1 and status = 'going' and kind <> 'photo' and (kind = 'next') = $3 and at > now() - ${STALE}) as going
         from settings`,
        [businessId, kind === "photo", kind === "next"],
      );
      const s = rows[0]!;
      if (!s.on || s.spent + MOST[kind] > s.cents * 10_000) throw new No(409, `${staff} can’t write right now. You can still edit your posts yourself.`);
      if (kind !== "photo" && s.going) throw new No(409, `${staff} is still writing. Give it a moment.`);
      if (s.today >= (kind === "photo" ? PHOTOS_A_DAY : s.asks)) throw new No(429, `That’s all ${staff} can write for you today. Ask again tomorrow.`);
      const model = MODEL[s.quality];
      const made = await tx.query<{ id: string }>("insert into uses (business_id, key, kind, model, cost) values ($1, $2, $3, $4, $5) on conflict do nothing returning id", [businessId, key, kind, model, MOST[kind]]);
      if (!made.rows[0]) throw new No(409, `${staff} is still writing. Give it a moment.`);
      return { id: made.rows[0].id, model };
    });
  }

  /** `cost` is null when we were never told, and then what was set aside stays spent. */
  async failed(use: Use, problem: string, cost: number | null) {
    console.error(`Writing ${use.id} didn’t work: ${problem}`);
    await this.db.pool.query("update uses set status = 'failed', problem = $2, cost = coalesce($3, cost) where id = $1", [use.id, problem, cost]);
  }

  /** Tells the admins once when most of the month's money is gone. */
  async warn() {
    const { rows } = await this.db.pool.query<{ spent: number; cents: number }>(
      `update settings set writing_told = to_char(now() at time zone 'Africa/Lagos', 'YYYY-MM') || ':' || writing_cents
       where ${SPENT} >= writing_cents * 8000 and writing_told <> to_char(now() at time zone 'Africa/Lagos', 'YYYY-MM') || ':' || writing_cents
       returning ${SPENT} as spent, writing_cents as cents`,
    );
    if (!rows[0]) return;
    const admins = await this.db.pool.query<{ id: string; email: string }>("select id, email from users where role = 'admin' and removed_at is null and email is not null");
    const letter = writingLimitLetter(this.config.WEB_URL, showSpent(rows[0].spent), showSpent(rows[0].cents * 10_000));
    await Promise.all(admins.rows.map((a) => this.mail.send(a.id, a.email, "writing_limit", letter)));
  }
}
