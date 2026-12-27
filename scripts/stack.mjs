/* Starts the database, our server and the web app together, for `pnpm dev` and `pnpm review`. */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { localDb } from "../apps/api/local-db.mjs";
import { mailbox } from "./mailbox.mjs";
import { platforms } from "./platforms.mjs";
import { writer } from "./writer.mjs";

export const root = path.resolve(import.meta.dirname, "..");
const api = path.join(root, "apps/api");
const web = path.join(root, "apps/web");

export const answers = async (url, seconds = 30) => {
  for (let i = 0; i < seconds * 4; i++) {
    if (await fetch(url).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`${url} didn’t answer in ${seconds} seconds`);
};
const once = (args, env) =>
  new Promise((done, fail) => {
    let out = "";
    const p = spawn("node", args, { cwd: api, env });
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("close", (code) => (code ? fail(new Error(out)) : done(out)));
  });

export async function startStack({ webPort, apiPort, mailPort, writePort, outPort, live = false, keepIn, dbPort, log = "ignore", limits = "on" }) {
  const db = await localDb({ keepIn, port: dbPort });
  const mail = await mailbox(mailPort);
  // Real writing costs real money, so it is only used when asked for: WRITE_FOR_REAL=yes with your own key.
  const real = live && process.env.WRITE_FOR_REAL === "yes" && process.env.ANTHROPIC_API_KEY;
  const pen = real ? { url: "https://api.anthropic.com", close() {} } : await writer(writePort);
  const outside = await platforms(outPort, { pictures: true });
  // A new key each time: only these two programs need it, so it never has to be written down.
  const env = { ...process.env, DATABASE_URL: db.url, WEB_KEY: randomBytes(32).toString("hex"), WEB_URL: `http://localhost:${webPort}`, API_URL: `http://127.0.0.1:${apiPort}`, RATE_LIMITS: limits, RESEND_API_KEY: "local", RESEND_FROM: "10rota <hello@10rota.test>", RESEND_URL: `http://127.0.0.1:${mailPort}`, ANTHROPIC_API_KEY: real || "local", ANTHROPIC_URL: pen.url, ...outside.env, TOKENS_KEY: "0".repeat(64), SEND_EVERY: live ? "10" : "2" };
  const running = [];
  const end = () => {
    for (const p of running.splice(0)) {
      try {
        process.kill(-p.pid);
      } catch {
        // Already stopped.
      }
    }
  };
  // Also when a check crashes, so nothing is left running.
  process.once("exit", end);
  const stop = async () => {
    end();
    mail.close();
    pen.close();
    outside.close();
    await db.stop();
  };
  try {
    if (live) await once(["build.mjs"], env);
    await once(["dist/migrate.js"], env);
    const run = (cmd, args, cwd, more) => running.push(spawn(cmd, args, { cwd, env: { ...env, ...more }, stdio: log, detached: true }));
    if (live) run("node", ["build.mjs", "--watch"], api, {});
    run("node", [...(live ? ["--watch"] : []), "dist/main.js"], api, { NODE_ENV: live ? "development" : "test", PORT: String(apiPort) });
    run("npx", ["next", live ? "dev" : "start", "-p", String(webPort)], web, { NODE_ENV: live ? "development" : "production" });
    await Promise.all([answers(`${env.API_URL}/health`), answers(`${env.WEB_URL}/terms`, 90)]);
    return { env, db, mail, outside, stop, makeAdmin: async (email) => (await once(["dist/make-admin.js", email], env)).match(/http\S+/)[0] };
  } catch (e) {
    await stop();
    throw e;
  }
}
