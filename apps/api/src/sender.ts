import { Inject, Injectable, type BeforeApplicationShutdown, type OnApplicationBootstrap } from "@nestjs/common";
import { PLATFORM_NAME, land, sendId, whyWords, type Landed, type Platform, type Post, type SendWhy } from "@10rota/shared";
import { randomUUID } from "node:crypto";
import { Accounts } from "./accounts";
import { CONFIG, type Config } from "./config";
import { Db } from "./db";
import { accountOutLetter, postProblemLetter } from "./letters";
import { Mail } from "./mail";
import { Outside, Trouble, type Item, type Who } from "./platforms";
import { load, save } from "./store";

/* Sends approved posts when they are due. Each one is taken by a single worker for a few minutes, and every step is written down
   before the next begins. So if the server stops half way, the next look first asks the platform what is really there:

     ""         nothing has been asked yet
     "prepared" Instagram holds it, and nothing shows
     "out"      we were about to publish, so it may be out
     "asked"    TikTok has it and is working on it

   The rule above all others: never post the same thing twice. When we can't tell, a person decides. */

const LEASE = "3 minutes";
const LATE = 12 * 3_600_000;
const TRIES = 6;
const INBOX_EVERY = 15 * 60;
const INBOX_FOR = 3 * 86_400_000;
const LANES = 4;
const HOUR = 3_600_000;

type Job = { business: string; postId: string; platform: Platform; status: "sending" | "inbox"; step: string; tries: number; startedAt: Date; outsideId: string | null; pic: string; dueAt: Date; demo: boolean; post: Post; lease: string; connectedAt?: Date; asking?: boolean };
type Mark = { step?: string; outsideId?: string | null; tries?: number };
/** Someone else has it now, or the owner changed it. Whatever we were doing no longer counts. */
class Lost extends Error {}

@Injectable()
export class Sender implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private timer?: NodeJS.Timeout;
  private going?: Promise<void>;
  private renewed = 0;
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    @Inject(Db) private readonly db: Db,
    @Inject(Outside) private readonly outside: Outside,
    @Inject(Accounts) private readonly accounts: Accounts,
    @Inject(Mail) private readonly mail: Mail,
  ) {}

  onApplicationBootstrap() {
    if (this.config.SEND_EVERY) this.timer = setInterval(() => this.nudge(), this.config.SEND_EVERY * 1000);
  }
  async beforeApplicationShutdown() {
    clearInterval(this.timer);
    await this.going;
  }

  /** Looks now, unless it is already looking. */
  nudge() {
    this.going ??= this.look()
      .catch((e: unknown) => console.error("Sending stopped early:", e instanceof Error ? e.message : e))
      .finally(() => (this.going = undefined));
  }
  private async look() {
    if (Date.now() - this.renewed > HOUR) {
      this.renewed = Date.now();
      await this.renewInstagram();
    }
    await this.tick();
  }

  /** Works through everything that is due. */
  async tick() {
    const lane = async () => {
      for (let job = await this.claim(); job; job = await this.claim()) await this.run(job);
    };
    await Promise.all(Array.from({ length: LANES }, lane));
  }

  /** Takes one that is due. The business is locked for a moment too, so the owner can't change a post in the same instant. */
  private claim(): Promise<Job | null> {
    return this.db.system(async (tx) => {
      const { rows } = await tx.query(
        `select s.*, b.demo, p.data as post from sends s join businesses b on b.id = s.business_id
           join posts p on p.business_id = s.business_id and p.id = s.post_id cross join settings st
         where s.status in ('waiting','sending','inbox') and (s.status <> 'inbox' or s.next_at is not null)
           and coalesce(s.next_at, s.due_at) <= now() and coalesce(s.lease_until, '-infinity') < now() and b.removed_at is null
           and (b.demo or (s.platform = any($1) and (st.sending ->> s.platform)::boolean))
           and (s.status <> 'waiting' or (b.stopped_at is null and not coalesce((b.social ->> 'paused')::boolean, false)
             and p.status = 'approved' and p.data ->> 'approvedVersion' = p.data ->> 'version'))
         order by coalesce(s.next_at, s.due_at) limit 1 for update of s skip locked for no key update of b skip locked`,
        [this.outside.ready],
      );
      const s = rows[0];
      if (!s) return null;
      const lease = randomUUID();
      const { rows: now } = await tx.query<{ started_at: Date; status: Job["status"] }>(
        `update sends set status = case status when 'waiting' then 'sending' else status end, lease = $4, lease_until = now() + interval '${LEASE}', started_at = coalesce(started_at, now())
         where business_id = $1 and post_id = $2 and platform = $3 returning started_at, status`,
        [s.business_id, s.post_id, s.platform, lease],
      );
      if (s.status === "waiting") await tx.query("update businesses set rev = rev + 1 where id = $1", [s.business_id]);
      return { business: s.business_id, postId: s.post_id, platform: s.platform, status: now[0]!.status, step: s.step, tries: s.tries, startedAt: now[0]!.started_at, outsideId: s.outside_id, pic: s.pic, dueAt: s.due_at, demo: s.demo, post: s.post, lease };
    });
  }

  private async run(job: Job) {
    try {
      if (!job.step && Date.now() - job.dueAt.getTime() > LATE) return await this.finish(job, { status: "failed", why: "late" });
      // A sample shows what would happen. Nothing leaves this server.
      if (job.demo) return await this.finish(job, { status: job.platform === "tiktok" ? "inbox" : "sent", link: null });
      const { connectedAt, ...who } = await this.db.system((tx) => this.accounts.open(tx, job.business, job.platform));
      job.connectedAt = connectedAt;
      await this[job.platform](job, who);
    } catch (e) {
      if (e instanceof Lost) return;
      try {
        await this.trouble(job, e);
      } catch (again) {
        // Nothing more can be written down now. The hold on it runs out, and the next look starts by asking what is there.
        if (!(again instanceof Lost)) console.error("A send could not be noted:", again instanceof Error ? again.message : again);
      }
    }
  }

  private item({ post, pic }: Job): Item {
    const own = post.image.startsWith("/me/photos/");
    // Our own pictures have a copy cut to the shape and size every platform takes.
    return { caption: post.caption, topic: post.topic, alt: post.imageAlt, image: `${this.config.WEB_URL}${own ? `/p/${pic}.jpg` : post.image.replace("/photos/", "/photos/send/")}` };
  }
  private since = (job: Job) => Date.now() - job.startedAt.getTime();

  private async instagram(job: Job, who: Who) {
    if (!job.outsideId) return this.wait(job, 3, { step: "prepared", outsideId: await this.outside.instagramPrepare(who, this.item(job)) });
    const stage = await this.outside.instagramStage(who, job.outsideId);
    if (stage.at === "sent") return this.finish(job, { status: "sent", link: stage.link });
    if (stage.at === "gone") return this.wait(job, 0, { step: "", outsideId: null });
    if (stage.at === "working") {
      if (this.since(job) > 20 * 60_000) throw new Trouble("no", "down", "Never finished preparing it");
      return this.wait(job, 15);
    }
    await this.keep(job, { step: "out" });
    job.asking = true;
    await this.finish(job, { status: "sent", link: await this.outside.instagramPublish(who, job.outsideId) });
  }

  private async facebook(job: Job, who: Who) {
    if (job.step === "out") {
      const found = await this.outside.facebookFind(who, this.item(job), job.startedAt);
      if (found.at === "sent") return this.finish(job, { status: "sent", link: found.link });
      if (job.tries >= 3) return this.finish(job, { status: "unsure", why: "unsure" }, "Not on the Page after three looks");
      throw new Trouble("lost", "unsure", "Not on the Page yet");
    }
    await this.keep(job, { step: "out" });
    job.asking = true;
    await this.finish(job, { status: "sent", link: await this.outside.facebookPost(who, this.item(job)) });
  }

  private async tiktok(job: Job, who: Who) {
    // It stopped answering while we handed the draft over, and has no way to look for one.
    if (job.step === "out") return this.finish(job, { status: "unsure", why: "unsure" }, "No answer when the draft was handed over");
    // Already in their inbox, but we have since forgotten which draft it was. There is nothing to look at, and no second one to send.
    if (!job.outsideId && job.status === "inbox") return this.wait(job, null);
    if (!job.outsideId) {
      await this.keep(job, { step: "out" });
      job.asking = true;
      return this.wait(job, 5, { step: "asked", outsideId: await this.outside.tiktokDraft(who, this.item(job)) });
    }
    const stage = await this.outside.tiktokStage(who, job.outsideId);
    if (stage.at === "sent") return this.finish(job, { status: "sent", link: stage.link });
    if (stage.at === "inbox") return job.status === "inbox" ? this.again(job) : this.finish(job, { status: "inbox", link: null });
    if (this.since(job) > 2 * HOUR && job.status !== "inbox") return this.finish(job, { status: "unsure", why: "unsure" }, "Still working on it after two hours");
    return job.status === "inbox" ? this.again(job) : this.wait(job, 30);
  }
  /** Looks again later to see if the owner has posted it, for a few days. */
  private again(job: Job) {
    return this.wait(job, this.since(job) > INBOX_FOR ? null : INBOX_EVERY);
  }

  private async trouble(job: Job, e: unknown) {
    const t = e instanceof Trouble ? e : new Trouble("lost", "down", `Our side: ${e instanceof Error ? e.name : "unknown"}`);
    if (!(e instanceof Trouble)) console.error(e);
    if (job.status === "inbox") {
      // It is already in their inbox. Not being able to look doesn't change that.
      if (t.why === "signed_out") await this.expire(job);
      return t.kind === "no" ? this.wait(job, null) : this.again(job);
    }
    // An earlier try may have gone out, and now they won't let us look. Calling that "didn't go" would send it twice later.
    if (t.kind === "no" && job.step === "out" && !job.asking && t.why !== "picture") {
      await this.finish(job, { status: "unsure", why: "unsure" }, t.detail);
      return t.why === "signed_out" ? this.expire(job) : undefined;
    }
    if (t.kind === "no") return this.finish(job, { status: "failed", why: t.why }, t.detail);
    const tries = job.tries + 1;
    // They clearly said "not now", so what we were about to do hasn't happened.
    const step = t.kind === "later" && job.asking ? "" : undefined;
    const maybeOut = job.step === "out" && step !== "";
    if (tries >= TRIES) return this.finish(job, maybeOut ? { status: "unsure", why: "unsure" } : { status: "failed", why: "down" }, t.detail);
    console.error(`${job.platform} ${job.business}/${job.postId}, try ${tries}: ${t.detail}`);
    return this.wait(job, 30 * 2 ** tries, { tries, ...(step !== undefined && { step }) });
  }

  /** Writes down how far it got, while it is still ours. Anything that can't be taken back is written down first. */
  private async keep(job: Job, mark: Mark) {
    const { rowCount } = await this.db.pool.query(
      "update sends set step = $5, outside_id = $6, tries = $7 where business_id = $1 and post_id = $2 and platform = $3 and lease = $4 and lease_until > now() + interval '30 seconds'",
      [...this.where(job), mark.step ?? job.step, mark.outsideId === undefined ? job.outsideId : mark.outsideId, mark.tries ?? job.tries],
    );
    if (!rowCount) throw new Lost();
    Object.assign(job, mark);
  }
  /** Lets go of it until later. null means nobody needs to look again. */
  private async wait(job: Job, seconds: number | null, mark: Mark = {}) {
    await this.db.pool.query(
      `update sends set step = $5, outside_id = $6, tries = $7, lease = null, lease_until = null, next_at = now() + make_interval(secs => $8)
       where business_id = $1 and post_id = $2 and platform = $3 and lease = $4`,
      [...this.where(job), mark.step ?? job.step, mark.outsideId === undefined ? job.outsideId : mark.outsideId, mark.tries ?? job.tries, seconds],
    );
  }
  private where = (job: Job) => [job.business, job.postId, job.platform, job.lease];

  /** The end of it: what happened goes on the post, and the owner hears about it when they are needed. */
  private async finish(job: Job, got: Landed, detail = "") {
    const saved = await this.db.system(async (tx) => {
      const ws = await load(tx, job.business, { writing: false, open: [] }, true);
      const mine = await tx.query("select from sends where business_id = $1 and post_id = $2 and platform = $3 and lease = $4 for update", this.where(job));
      if (!ws || !mine.rowCount) return false;
      await save(tx, job.business, ws, { ...land(ws, sendId(job.postId, job.platform), got, new Date()), rev: ws.rev + 1 });
      await tx.query("update sends set detail = $4, next_at = now() + make_interval(secs => $5) where business_id = $1 and post_id = $2 and platform = $3", [job.business, job.postId, job.platform, detail || null, got.status === "inbox" && !job.demo ? INBOX_EVERY : null]);
      await tx.query("insert into events (business_id, action, target, said) values ($1, $2, $3, '')", [job.business, `send.${got.status}`, job.postId]);
      return true;
    });
    if (!saved || !("why" in got)) return;
    if (detail) console.error(`${job.platform} ${job.business}/${job.postId}, ${got.status}: ${detail}`);
    if (got.why === "signed_out") await this.expire(job);
    else await this.tell(job, got.why);
  }

  /** The platform no longer takes this account's key. The owner is told once. One connected again in the meantime is left alone. */
  private async expire({ business, platform, connectedAt }: Pick<Job, "business" | "platform" | "connectedAt">) {
    const { rows } = await this.db.pool.query<{ name: string }>(
      `update connections set status = 'expired', token = null, refresh = null where business_id = $1 and platform = $2 and status = 'on' and date_trunc('milliseconds', connected_at) = coalesce($3, date_trunc('milliseconds', connected_at)) returning name`,
      [business, platform, connectedAt ?? null],
    );
    if (!rows[0]) return;
    await this.db.pool.query("update businesses set rev = rev + 1 where id = $1", [business]);
    await this.accountOut(business, platform);
  }
  /** At most once a day, however it is asked for. false when it went out less than a day ago. */
  async accountOut(business: string, platform: Platform) {
    const { rows } = await this.db.pool.query<{ name: string }>(
      "update connections set emailed_at = now() where business_id = $1 and platform = $2 and status = 'expired' and coalesce(emailed_at, '-infinity') < now() - interval '1 day' returning name",
      [business, platform],
    );
    if (!rows[0]) return false;
    for (const o of await this.owners(business)) await this.mail.send(o.id, o.email, "account_out", accountOutLetter(this.config.WEB_URL, o.name, PLATFORM_NAME[platform], rows[0].name));
    return true;
  }
  /** One email for a post, even when two platforms turn it down. */
  private async tell(job: Job, why: SendWhy) {
    if (job.demo) return;
    const { rowCount } = await this.db.system(async (tx) => {
      await tx.query("select from businesses where id = $1 for no key update", [job.business]);
      return tx.query(
        `update sends set told_at = now() where business_id = $1 and post_id = $2 and platform = $3
           and not exists (select from sends o where o.business_id = $1 and o.post_id = $2 and o.told_at > now() - interval '1 hour')`,
        [job.business, job.postId, job.platform],
      );
    });
    if (rowCount) for (const o of await this.owners(job.business)) await this.mail.send(o.id, o.email, "post_problem", postProblemLetter(this.config.WEB_URL, o.name, job.postId, whyWords(why, job.platform)));
  }
  private async owners(business: string) {
    const { rows } = await this.db.pool.query<{ id: string; email: string; name: string }>("select id, email, name from users where business_id = $1 and removed_at is null and email is not null", [business]);
    return rows;
  }

  /** Instagram's keys last 60 days and can be made new before that, so an owner who posts now and then is never signed out. */
  async renewInstagram() {
    if (!this.outside.ready.includes("instagram")) return;
    const { rows } = await this.db.pool.query<{ business_id: string }>(
      "select business_id from connections where platform = 'instagram' and status = 'on' and token is not null and expires_at < now() + interval '10 days' and connected_at < now() - interval '1 day' limit 200",
    );
    for (const { business_id: business } of rows) {
      let connectedAt: Date | undefined;
      try {
        await this.db.system(async (tx) => {
          const who = await this.accounts.open(tx, business, "instagram");
          connectedAt = who.connectedAt;
          await this.accounts.renew(tx, business, "instagram", who.token, null);
        });
      } catch (e) {
        if (e instanceof Trouble && e.why === "signed_out" && connectedAt) await this.expire({ business, platform: "instagram", connectedAt });
        else console.error(`Instagram key for ${business} wasn’t renewed: ${e instanceof Trouble ? e.detail : e instanceof Error ? e.name : "unknown"}`);
      }
    }
  }
}
