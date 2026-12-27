import { Body, Controller, Get, Headers, HttpCode, Inject, Injectable, Post } from "@nestjs/common";
import { act, actionSchema, needsEmail, type Workspace } from "@10rota/shared";
import { z } from "zod";
import { Db, type Tx } from "./db";
import { meOf } from "./auth";
import { For, Me, No, read, type Person } from "./http";
import { load, save } from "./store";
import { Switches } from "./switches";

export const GONE = "This business is no longer here.";

/** Writes a change and the note about it, inside the transaction that locked the business. */
export async function commit(tx: Tx, person: Person, old: Workspace, now: Workspace, note: { key: string; action: string; target: string | null; said: string }) {
  const id = person.businessId!;
  const next = { ...now, rev: old.rev + 1 };
  await save(tx, id, old, next);
  await tx.query("insert into events (business_id, user_id, key, action, target, said) values ($1, $2, $3, $4, $5, $6)", [id, person.id, note.key, note.action, note.target, note.said]);
  return next;
}

@Injectable()
export class Workspaces {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(Switches) private readonly switches: Switches,
  ) {}

  async open(id: string): Promise<Workspace> {
    const live = await this.switches.now();
    return this.db.business(id, async (tx) => {
      const ws = await load(tx, id, live);
      if (!ws) throw new No(404, GONE);
      await tx.query("update businesses set seen_at = now() where id = $1 and seen_at < now() - interval '5 minutes'", [id]);
      return ws;
    });
  }

  /** One change: lock the business, apply the shared rule, write what changed and note it, all or nothing. */
  async act(person: Person, input: unknown, sentKey: string | undefined) {
    const id = person.businessId!;
    const action = read(actionSchema, input);
    if (!person.confirmed && needsEmail(action)) throw new No(403, "Confirm your email first.", "email");
    const key = read(z.uuid("Each change needs its own key."), sentKey);
    const live = await this.switches.now();
    return this.db.business(id, async (tx) => {
      const ws = await load(tx, id, live, true);
      if (!ws) throw new No(404, GONE);
      const before = await tx.query<{ said: string }>("select said from events where business_id = $1 and key = $2", [id, key]);
      if (before.rows[0]) return { said: before.rows[0].said, ws };
      const result = act(ws, action, new Date());
      if (!result.ok) throw new No(422, result.error);
      const next = await commit(tx, person, ws, result.ws, { key, action: action.type, target: "id" in action ? action.id : null, said: result.said });
      return { said: result.said, ws: next };
    });
  }
}

@For("owner")
@Controller()
export class WorkspaceController {
  constructor(@Inject(Workspaces) private readonly workspaces: Workspaces) {}

  @Get("workspace")
  async open(@Me() me: Person) {
    return { id: me.businessId, ws: await this.workspaces.open(me.businessId!), me: meOf(me) };
  }

  @HttpCode(200)
  @Post("act")
  act(@Me() me: Person, @Body() body: unknown, @Headers("idempotency-key") key?: string) {
    return this.workspaces.act(me, body, key);
  }
}
