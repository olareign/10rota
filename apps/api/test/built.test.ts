import { spawn, execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { expect, it } from "vitest";

const cwd = path.resolve(import.meta.dirname, "..");

// Some hosts refuse `require` of a package made of modules, so this starts the built server under that rule.
it("starts from its built files on a strict host", async () => {
  await promisify(execFile)("node", ["build.mjs"], { cwd });
  // Nothing answers at this database address. A caller without the key is refused before it is needed.
  const env = { ...process.env, PORT: "3399", NODE_ENV: "production", RATE_LIMITS: "on", WEB_KEY: "k".repeat(40), WEB_URL: "http://web.test", DATABASE_URL: "postgres://nobody@127.0.0.1:1/none" };
  const p = spawn("node", ["--no-experimental-require-module", "dist/main.js"], { cwd, env });
  let said = "";
  p.stderr.on("data", (d) => (said += d));
  try {
    await expect.poll(() => fetch("http://127.0.0.1:3399/offer").then((r) => r.status, () => said), { timeout: 20_000 }).toBe(403);
  } finally {
    p.kill();
  }
}, 30_000);
