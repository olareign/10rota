import { Inject, Injectable, type OnApplicationShutdown } from "@nestjs/common";
import pg from "pg";
import { CONFIG, type Config } from "./config";

export type Tx = pg.PoolClient;

@Injectable()
export class Db implements OnApplicationShutdown {
  readonly pool: pg.Pool;
  constructor(@Inject(CONFIG) config: Config) {
    this.pool = new pg.Pool({ connectionString: config.DATABASE_URL, max: 10, connectionTimeoutMillis: 8000 });
    // A dropped idle connection is replaced by the pool. Without this line it would end the process.
    this.pool.on("error", (e) => console.error("Database connection lost:", e.message));
  }
  onApplicationShutdown() {
    return this.pool.end();
  }

  /** The system's own work: signing in, samples and the admin side. It can see every business, so keep it to those. */
  async system<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    const tx = await this.pool.connect();
    let broken: Error | undefined;
    try {
      await tx.query("begin");
      const done = await work(tx);
      await tx.query("commit");
      return done;
    } catch (e) {
      await tx.query("rollback").catch((r: Error) => (broken = r));
      throw e;
    } finally {
      tx.release(broken);
    }
  }

  /** An owner's work. The database itself hides every other business until the transaction ends. */
  business<T>(id: string, work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.system(async (tx) => {
      await tx.query("select set_config('app.business', $1, true)", [id]);
      await tx.query("set local role rota_app");
      return work(tx);
    });
  }
}
