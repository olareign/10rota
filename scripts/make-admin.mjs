/* `pnpm make-admin you@example.com`, while `pnpm dev` is running: prints a link where that person chooses a password. */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { localUrl } from "../apps/api/local-db.mjs";
import { root } from "./stack.mjs";

const env = { ...process.env, DATABASE_URL: localUrl(3221), WEB_URL: "http://localhost:3210", WEB_KEY: "not needed to make an admin link" };
process.exit(spawnSync("node", ["--import", "tsx", "src/make-admin.ts", process.argv[2] ?? ""], { cwd: path.join(root, "apps/api"), env, stdio: "inherit" }).status ?? 1);
