import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";

const DIR = path.resolve(import.meta.dirname, "../migrations");

/** Runs each migration file once, in order. Two servers starting together wait for each other. */
export async function migrate(url: string) {
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  try {
    await db.query("select pg_advisory_lock(7081)");
    await db.query("create table if not exists migrations (name text primary key, at timestamptz not null default now())");
    const done = new Set((await db.query<{ name: string }>("select name from migrations")).rows.map((r) => r.name));
    for (const name of (await readdir(DIR)).filter((f) => f.endsWith(".sql")).sort()) {
      if (done.has(name)) continue;
      await db.query("begin");
      try {
        await db.query(await readFile(path.join(DIR, name), "utf8"));
        await db.query("insert into migrations (name) values ($1)", [name]);
        await db.query("commit");
      } catch (e) {
        await db.query("rollback");
        throw new Error(`Migration ${name} failed`, { cause: e });
      }
      console.log(`Applied ${name}`);
    }
  } finally {
    await db.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL first");
  await migrate(process.env.DATABASE_URL);
}
