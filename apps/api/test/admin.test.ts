import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrate } from "../src/migrate";
import { readConfig } from "../src/config";
import { server } from "./server";

let s: Awaited<ReturnType<typeof server>>;
let boss: Awaited<ReturnType<typeof s.admin>>;
beforeAll(async () => {
  s = await server();
  boss = await s.admin();
});
afterAll(() => s?.stop());
const find = async (search: string, more = "") => (await s.call("GET", `/admin/businesses?search=${encodeURIComponent(search)}${more}`, { token: boss.token })).body;
const change = (id: string, body: unknown) => s.call("POST", `/admin/businesses/${id}`, { token: boss.token, body });

describe("who can open what", () => {
  const ADMIN = ["/admin/overview", "/admin/businesses", "/admin/businesses/00000000-0000-4000-8000-000000000000", "/admin/history", "/admin/settings", "/admin/writing", "/admin/accounts", "/admin/deletions"];
  it("keeps every admin page from owners, samples and strangers", async () => {
    const owner = await s.signUp("Curious");
    const sample = (await s.call("POST", "/auth/sample")).body.token;
    for (const path of ADMIN) {
      expect((await s.call("GET", path)).status, path).toBe(401);
      expect((await s.call("GET", path, { token: "made-up" })).status, path).toBe(401);
      expect((await s.call("GET", path, { token: owner.token })).status, path).toBe(403);
      expect((await s.call("GET", path, { token: sample })).status, path).toBe(403);
    }
    for (const path of ["/admin/settings", "/admin/writing", "/admin/deletions", "/admin/businesses/00000000-0000-4000-8000-000000000000"])
      expect((await s.call("POST", path, { token: owner.token, body: {} })).status, path).toBe(403);
  });
  it("gives admins no business, and strangers nothing at all", async () => {
    expect((await s.call("GET", "/workspace", { token: boss.token })).status).toBe(403);
    expect((await s.act(boss.token, { type: "sales.wait" })).status).toBe(403);
    expect((await s.call("GET", "/workspace")).status).toBe(401);
    expect((await s.call("POST", "/act", { body: {} })).status).toBe(401);
  });
  it("answers only our own web app", async () => {
    expect((await s.call("POST", "/auth/sample", { headers: { "x-web-key": "wrong" } })).status).toBe(403);
    expect((await s.call("GET", "/health", { headers: { "x-web-key": "" } })).status).toBe(200);
  });
});

describe("businesses", () => {
  it("shows a sign-up at once, and never samples or private words", async () => {
    const { token, email } = await s.signUp("Fresh Bakery");
    await s.act(token, { type: "ask", text: "my private question" });
    await s.act(token, { type: "post.approve", id: "p1", version: 1 });
    const page = await find("fresh bak");
    expect(page).toMatchObject({ total: 1, page: 1, totalPages: 1 });
    expect(page.items[0]).toMatchObject({ name: "Fresh Bakery", person: "Ada Obi", confirmed: true, introduced: false, email, approved: 1, posts: 3, freePosts: 3, stopped: false });
    const one = await s.call("GET", `/admin/businesses/${page.items[0].id}`, { token: boss.token });
    expect(one.body.activity.map((a: { text: string }) => a.text)).toEqual(["Approved a post"]);
    expect(JSON.stringify(one.body)).not.toContain("private question");
    await s.call("POST", "/auth/sample");
    expect((await find("Ada Homes")).total).toBe(0);
    expect((await s.call("GET", "/admin/businesses/nonsense", { token: boss.token })).status).toBe(404);
  });

  it("searches for the characters typed, filters, sorts and pages", async () => {
    await s.signUp("50% Off Chairs");
    expect((await find("50%")).total).toBe(1);
    expect((await find("' or 1=1 --")).total).toBe(0);
    for (let i = 0; i < 21; i++) await s.signUp(`Page ${String(i).padStart(2, "0")}`);
    const first = await find("Page", "&sort=name");
    expect(first).toMatchObject({ total: 21, totalPages: 2 });
    expect(first.items[0].name).toBe("Page 00");
    expect((await find("Page", "&sort=name&page=2")).items.map((b: { name: string }) => b.name)).toEqual(["Page 20"]);
    expect((await s.call("GET", "/admin/businesses?filter=nonsense", { token: boss.token })).status).toBe(400);
  });

  it("changes free posts, and the owner can use them straight away", async () => {
    const { token } = await s.signUp("Generous");
    const { id } = (await find("Generous")).items[0];
    expect((await change(id, { type: "free_posts", value: 0 })).status).toBe(200);
    expect((await s.act(token, { type: "post.approve", id: "p1", version: 1 })).status).toBe(422);
    await change(id, { type: "free_posts", value: 5 });
    expect((await s.act(token, { type: "post.approve", id: "p1", version: 1 })).status).toBe(200);
    expect((await change(id, { type: "free_posts", value: -1 })).status).toBe(400);
  });

  it("stops an account so it can be read but not changed, then starts it again", async () => {
    const { token } = await s.signUp("Stopped Shop");
    const { id } = (await find("Stopped Shop")).items[0];
    await change(id, { type: "stop" });
    expect((await s.open(token)).stopped).toBe(true);
    expect((await s.act(token, { type: "post.skip", id: "p1" })).body.error).toMatch(/stopped/);
    await change(id, { type: "open" });
    expect((await s.act(token, { type: "post.skip", id: "p1" })).status).toBe(200);
  });

  it("removes a business: signed out at once, kept in the records, and the email can join again", async () => {
    const { token, email } = await s.signUp("Goodbye");
    const { id } = (await find("Goodbye")).items[0];
    await change(id, { type: "remove" });
    expect((await s.call("GET", "/workspace", { token })).status).toBe(401);
    expect((await s.call("POST", "/auth/sign-in", { body: { email, password: "a long password" } })).status).toBe(401);
    expect((await find("Goodbye")).total).toBe(0);
    expect((await find("Goodbye", "&filter=removed")).total).toBe(1);
    expect((await change(id, { type: "stop" })).status).toBe(409);
    await s.signUp("Goodbye Again", email);
  });

  it("counts who is waiting until they are contacted", async () => {
    const { token } = await s.signUp("Eager");
    const before = (await s.overview(boss.token)).attention.waiting;
    await s.act(token, { type: "sales.wait" });
    expect((await s.overview(boss.token)).attention.waiting).toBe(before + 1);
    const { id } = (await find("Eager", "&filter=waiting")).items[0];
    await change(id, { type: "contacted" });
    expect((await s.overview(boss.token)).attention.waiting).toBe(before);
  });
});

describe("a forgotten password", () => {
  it("reaches the admin when the email can’t go, whose link works once and signs everyone else out", async () => {
    const { token, email } = await s.signUp("Forgetful");
    s.post.box.answer = 422;
    expect((await s.call("POST", "/auth/forgot", { body: { email } })).status).toBe(204);
    expect((await s.call("POST", "/auth/forgot", { body: { email: "nobody@example.com" } })).status).toBe(204);
    await expect.poll(async () => (await find("Forgetful", "&filter=password")).total).toBe(1);
    s.post.box.answer = 200;
    const { id } = (await find("Forgetful", "&filter=password")).items[0];
    const old = (await change(id, { type: "password_link" })).body.link.split("#")[1];
    const link = (await change(id, { type: "password_link" })).body.link.split("#")[1];
    const use = (t: string) => s.call("POST", "/auth/new-password", { body: { token: t, password: "a newer password" } });
    expect((await use(old)).status).toBe(410);
    expect((await Promise.all([use(link), use(link)])).map((r) => r.status).sort()).toEqual([204, 410]);
    expect((await s.call("GET", "/workspace", { token })).status).toBe(401);
    expect((await s.call("POST", "/auth/sign-in", { body: { email, password: "a newer password" } })).status).toBe(200);
    expect((await find("Forgetful", "&filter=password")).total).toBe(0);
  });
});

describe("settings and history", () => {
  it("closes sign-ups and changes what new businesses get, noting who did it", async () => {
    const save = (freePosts: number, signUpsOpen: boolean) => s.call("POST", "/admin/settings", { token: boss.token, body: { freePosts, signUpsOpen } });
    await save(7, false);
    await expect(s.signUp("Too Late")).rejects.toThrow(/not taking new businesses/);
    expect((await s.call("GET", "/offer")).body).toEqual({ freePosts: 7, signUpsOpen: false });
    await save(7, true);
    expect((await s.open((await s.signUp("Lucky")).token)).freePosts).toBe(7);
    await save(3, true);
    const notes = (await s.call("GET", "/admin/history?search=sign-ups", { token: boss.token })).body;
    expect(notes.items.map((n: { text: string }) => n.text)).toEqual(["Opened sign-ups", "Closed sign-ups"]);
    expect(notes.items[0].who).toBe(boss.email);
  });
});

describe("starting up", () => {
  it("runs each migration once, even from two servers", async () => {
    await Promise.all([migrate(s.url), migrate(s.url)]);
    expect((await s.db.pool.query("select count(*)::int as n from migrations")).rows[0].n).toBe(5);
  });
  it("refuses missing secrets and never repeats their value", () => {
    expect(() => readConfig({ DATABASE_URL: "postgres://x", WEB_KEY: "short-secret", WEB_URL: "http://a.test" })).toThrow(/WEB_KEY/);
    expect(() => readConfig({ DATABASE_URL: "postgres://x", WEB_KEY: "short-secret", WEB_URL: "http://a.test" })).not.toThrow(/short-secret/);
    expect(() => readConfig({ NODE_ENV: "production", RATE_LIMITS: "off", DATABASE_URL: "postgres://x", WEB_KEY: "k".repeat(32), WEB_URL: "http://a.test" })).toThrow(/RATE_LIMITS/);
    expect(() => readConfig({ NODE_ENV: "production", ANTHROPIC_URL: "http://a.test", DATABASE_URL: "postgres://x", WEB_KEY: "k".repeat(32), WEB_URL: "http://a.test" })).toThrow(/ANTHROPIC_URL/);
  });
});
