import type { Overview, Workspace } from "@10rota/shared";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
// @ts-expect-error A plain script shared with `pnpm dev`.
import { localDb } from "../local-db.mjs";
import { start } from "../src/app";
import { readConfig } from "../src/config";
import { Db } from "../src/db";
import { passwordLink } from "../src/auth";
import { migrate } from "../src/migrate";

export const WEB_KEY = "k".repeat(40);
export type Answer = { status: number; body: any };

export type Sent = { to: string; subject: string; text: string; html: string; key: string };

/** Stands in for Resend: keeps every email, and can be told to refuse or break. */
async function postbox() {
  const box = { emails: [] as Sent[], answer: 200, asked: 0 };
  const http = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      box.asked++;
      if (box.answer === 200) box.emails.push({ ...JSON.parse(body), key: req.headers["idempotency-key"] });
      res.writeHead(box.answer, { "content-type": "application/json" }).end(JSON.stringify({ id: `re_${box.emails.length}` }));
    });
  });
  await new Promise<void>((r) => http.listen(0, "127.0.0.1", r));
  const to = (email: string) => box.emails.filter((e) => e.to === email);
  /** Waits, because some emails go out after the answer. */
  const next = async (email: string, subject: RegExp, after = 0) => {
    for (let i = 0; i < 100; i++) {
      const found = to(email).filter((e) => subject.test(e.subject));
      if (found.length > after) return found.at(-1)!;
      await new Promise((r) => setTimeout(r, 30));
    }
    throw new Error(`No email to ${email} about ${subject}`);
  };
  return { box, to, next, url: `http://127.0.0.1:${(http.address() as AddressInfo).port}`, close: () => http.close() };
}

/** The real server on a real, empty database. */
export async function server({ limits = "off", emails = true }: { limits?: "on" | "off"; emails?: boolean } = {}) {
  const post = await postbox();
  const local = await localDb();
  await migrate(local.url);
  const config = { ...readConfig({ NODE_ENV: "test", DATABASE_URL: local.url, WEB_KEY, WEB_URL: "http://web.test", RATE_LIMITS: limits, ...(emails && { RESEND_API_KEY: "re_test", RESEND_FROM: "10rota <hello@10rota.test>", RESEND_URL: post.url }) }), PORT: 0 };
  const app = await start(config);
  const base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  const db = app.get(Db);

  const call = async (method: string, path: string, { token, body, headers }: { token?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<Answer> => {
    const res = await fetch(base + path, {
      method,
      headers: { "x-web-key": WEB_KEY, "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }), ...headers },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
  const code = async (email: string, after = 0) => (await post.next(email, /code/, after)).subject.slice(0, 6);
  const confirm = (token: string, digits: string) => call("POST", "/auth/confirm", { token, body: { code: digits } });
  const signUp = async (name: string, email = `${randomUUID()}@example.com`, confirmed = emails) => {
    const r = await call("POST", "/auth/sign-up", { body: { person: "Ada Obi", name, email, password: "a long password", agree: true } });
    if (r.status !== 201) throw new Error(JSON.stringify(r));
    if (confirmed) await confirm(r.body.token, await code(email));
    return { token: r.body.token as string, email };
  };
  const act = (token: string, action: unknown, key: string = randomUUID()) => call("POST", "/act", { token, body: action, headers: { "idempotency-key": key } });
  const open = async (token: string): Promise<Workspace> => (await call("GET", "/workspace", { token })).body.ws;
  const overview = async (token: string): Promise<Overview> => (await call("GET", "/admin/overview", { token })).body;
  const admin = async () => {
    const link = await db.system(async (tx) => {
      const { rows } = await tx.query("insert into users (role, email) values ('admin', $1) returning id", [`${randomUUID()}@10rota.test`]);
      return passwordLink(tx, rows[0].id, "http://web.test");
    });
    await call("POST", "/auth/new-password", { body: { token: link.split("#")[1], password: "the admin password" } });
    const { rows } = await db.pool.query("select email from users where role = 'admin' order by created_at desc limit 1");
    const r = await call("POST", "/auth/sign-in", { body: { email: rows[0].email, password: "the admin password" } });
    if (emails) await confirm(r.body.token, await code(rows[0].email));
    return { token: r.body.token as string, email: rows[0].email as string };
  };
  const stop = async () => {
    await app.close();
    post.close();
    await local.stop();
  };
  return { url: local.url as string, db, post, code, confirm, call, signUp, act, open, admin, overview, stop };
}
