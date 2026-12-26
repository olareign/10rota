/* Updates the database before a new server goes live. Preview branches have no database, so there is nothing to do. */
import { spawnSync } from "node:child_process";

const { MIGRATE_URL, VERCEL_ENV } = process.env;
if (VERCEL_ENV === "production" && !MIGRATE_URL) throw new Error("Set MIGRATE_URL first");
if (MIGRATE_URL) process.exitCode = spawnSync("node", ["dist/migrate.js"], { env: { ...process.env, DATABASE_URL: MIGRATE_URL }, stdio: "inherit" }).status ?? 1;
