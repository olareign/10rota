import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { expect, it } from "vitest";

const run = promisify(execFile);
const cwd = path.resolve(import.meta.dirname, "..");

// Vercel refuses `require` of a package made of modules, so this starts the built server under the same rule.
it("starts from its built files the way Vercel runs them", async () => {
  await run("node", ["build.mjs"], { cwd });
  const ask = `
    const http = await import("node:http");
    const { default: answer } = await import("./api/index.js");
    const s = http.createServer(answer).listen(0, async () => {
      const at = "http://127.0.0.1:" + s.address().port;
      console.log((await fetch(at + "/offer")).status);
      process.exit();
    });`;
  // Nothing listens at this address. A caller without the key is refused before the database is needed.
  const env = { ...process.env, NODE_ENV: "production", RATE_LIMITS: "on", WEB_KEY: "k".repeat(40), WEB_URL: "http://web.test", DATABASE_URL: "postgres://nobody@127.0.0.1:1/none" };
  const { stdout } = await run("node", ["--no-experimental-require-module", "--input-type=module", "-e", ask], { cwd, env });
  expect(stdout.trim()).toBe("403");
}, 30_000);
