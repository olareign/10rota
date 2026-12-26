import { Inject, Injectable, type OnModuleDestroy } from "@nestjs/common";
import type { EmailKind } from "@10rota/shared";
import { CONFIG, type Config } from "./config";
import { Db } from "./db";
import type { Letter } from "./letters";

const TRIES = 2;
export type Sent = "sent" | "failed" | "off";

/** Sends through Resend. Every email is noted before it goes, so nothing is lost without a trace and an admin can see it. */
@Injectable()
export class Mail implements OnModuleDestroy {
  readonly on: boolean;
  private readonly going = new Set<Promise<unknown>>();
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    @Inject(Db) private readonly db: Db,
  ) {
    this.on = !!config.RESEND_API_KEY;
    if (!this.on && config.NODE_ENV === "production") console.warn("Emails are off. Add RESEND_API_KEY to switch them on.");
  }
  /** Closing waits for what is on its way. */
  async onModuleDestroy() {
    await Promise.all(this.going);
  }

  /** Never throws: an email that fails must not undo what the person did. Call it after the change is saved. */
  async send(userId: string, to: string, kind: EmailKind, letter: Letter): Promise<Sent> {
    if (!this.on) return "off";
    const work = this.deliver(userId, to, kind, letter).catch((e: unknown): Sent => {
      console.error("An email could not be noted:", e instanceof Error ? e.message : e);
      return "failed";
    });
    this.going.add(work);
    try {
      return await work;
    } finally {
      this.going.delete(work);
    }
  }

  private async deliver(userId: string, to: string, kind: EmailKind, letter: Letter): Promise<Sent> {
    const { rows } = await this.db.pool.query<{ id: string }>("insert into emails (user_id, kind) values ($1, $2) returning id", [userId, kind]);
    const id = rows[0]!.id;
    let problem = "";
    for (let i = 0; i < TRIES; i++) {
      try {
        const res = await fetch(`${this.config.RESEND_URL}/emails`, {
          method: "POST",
          // The same key both times, so a try that worked without telling us isn't sent twice.
          headers: { authorization: `Bearer ${this.config.RESEND_API_KEY}`, "content-type": "application/json", "idempotency-key": `10rota-${userId}-${id}` },
          body: JSON.stringify({ from: this.config.RESEND_FROM, to, ...letter }),
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const { id: provider } = (await res.json().catch(() => ({}))) as { id?: string };
          await this.db.pool.query("update emails set status = 'sent', provider_id = $2 where id = $1", [id, provider ?? null]);
          return "sent";
        }
        problem = `Resend answered ${res.status}`;
        // A clear no won't change. Anything else may.
        if (res.status < 500 && res.status !== 429) break;
      } catch (e) {
        problem = e instanceof Error ? e.name : "No answer";
      }
      if (i + 1 < TRIES) await new Promise((r) => setTimeout(r, 400));
    }
    console.error(`Email ${id} (${kind}) didn’t go out: ${problem}`);
    await this.db.pool.query("update emails set status = 'failed', problem = $2 where id = $1", [id, problem]);
    return "failed";
  }
}
