/* A real Postgres for this computer only, used by `pnpm dev`, the tests and the review. No Docker needed.
   Give it a folder to keep the records; without one it is thrown away at the end. */
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

const freePort = () =>
  new Promise((done, fail) => {
    const s = createServer().once("error", fail);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => done(port));
    });
  });

export const localUrl = (port) => `postgres://rota:local-only@127.0.0.1:${port}/postgres`;

export async function localDb({ keepIn, port } = {}) {
  const dir = keepIn ?? (await mkdtemp(path.join(tmpdir(), "10rota-db-")));
  port ??= await freePort();
  const errors = [];
  const db = new EmbeddedPostgres({
    databaseDir: dir,
    port,
    user: "rota",
    // Guards nothing: this database only answers this computer and holds made-up or test records.
    password: "local-only",
    persistent: !!keepIn,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    postgresFlags: ["-c", "listen_addresses=127.0.0.1", "-c", "max_connections=40"],
    onLog: () => {},
    onError: (e) => errors.push(String(e)),
  });
  try {
    if (!existsSync(path.join(dir, "PG_VERSION"))) await db.initialise();
    await db.start();
  } catch (e) {
    throw new Error(`The local database didn’t start.\n${errors.join("\n")}`, { cause: e });
  }
  return { url: localUrl(port), stop: () => db.stop() };
}
