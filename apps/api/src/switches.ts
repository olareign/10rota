import type { Platform } from "@10rota/shared";
import { Inject, Injectable } from "@nestjs/common";
import { Budget } from "./budget";
import { Db } from "./db";
import { Outside } from "./platforms";
import type { Live } from "./store";

/** What is switched on right now, for the owner's screens and rules. */
@Injectable()
export class Switches {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(Budget) private readonly budget: Budget,
    @Inject(Outside) private readonly outside: Outside,
  ) {}

  async now(): Promise<Live> {
    const { rows } = await this.db.pool.query<{ sending: Record<Platform, boolean> }>("select sending from settings");
    return { writing: await this.budget.open(), open: this.outside.ready.filter((p) => rows[0]!.sending[p]) };
  }
}
