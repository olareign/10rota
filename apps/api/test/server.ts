import type { Overview, Workspace } from "@10rota/shared";
import { randomUUID } from "node:crypto";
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

/** The real server on a real, empty database. */
export async function server(limits: "on" | "off" = "off") {
  const local = await localDb();
  await migrate(local.url);
  const config = { ...readConfig({ NODE_ENV: "test", DATABASE_URL: local.url, WEB_KEY, WEB_URL: "http://web.test", RATE_LIMITS: limits }), PORT: 0 };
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
  const signUp = async (name: string, email = `${randomUUID()}@example.com`) => {
    const r = await call("POST", "/auth/sign-up", { body: { name, kind: "furniture", email, password: "a long password", agree: true } });
    if (r.status !== 201) throw new Error(JSON.stringify(r));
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
    return { token: r.body.token as string, email: rows[0].email as string };
  };
  const stop = async () => {
    await app.close();
    await local.stop();
  };
  return { url: local.url as string, db, call, signUp, act, open, admin, overview, stop };
}
