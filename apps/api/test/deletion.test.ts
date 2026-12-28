import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Platform } from "@10rota/shared";
import { Deletions } from "../src/deletion";
import { server } from "./server";

let s: Awaited<ReturnType<typeof server>>;
let boss: Awaited<ReturnType<typeof s.admin>>;
beforeAll(async () => {
  s = await server({ accounts: true });
  boss = await s.admin();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterAll(() => s?.stop());
beforeEach(async () => {
  s.post.box.answer = 200;
  Object.assign(s.outside.box, { posts: [], asked: [], next: {}, people: { instagram: "27100000000000001", facebook: "10200000000000001" } });
  await s.db.pool.query("delete from connections");
  await s.db.pool.query("delete from deletion_requests");
});

const PASSWORD = "a long password";
const shop = async (name = "Ada Homes", ...on: Platform[]) => {
  const owner = await s.signUp(name);
  for (const p of on) expect((await s.connect(owner.token, p)).status).toBe(200);
  return { ...owner, id: (await s.call("GET", "/workspace", { token: owner.token })).body.id as string };
};
const count = async (table: string, id: string) => (await s.db.pool.query(`select from ${table} where business_id = $1`, [id])).rowCount;
const exists = async (id: string) => (await s.db.pool.query("select from businesses where id = $1", [id])).rowCount === 1;
const ask = (email: string) => s.call("POST", "/deletion/ask", { body: { email } });
const link = async (email: string, after = 0) => (await s.post.next(email, /Delete your 10rota data/, after)).text.match(/confirm#(\S+)/)![1]!;
const confirm = (token: string) => s.call("POST", "/deletion/confirm", { body: { token } });
const look = (code: string) => s.call("GET", `/deletion/request/${code}`);
const meta = (platform: string, signed: string) => s.call("POST", `/deletion/from/${platform}`, { body: { signed } });
const list = async (more = "") => (await s.call("GET", `/admin/deletions?${more}`, { token: boss.token })).body;
const decide = (type: string, code: string) => s.call("POST", "/admin/deletions", { token: boss.token, body: { type, code } });
const until = async (ready: () => Promise<boolean>) => {
  for (let i = 0; i < 100; i++) {
    if (await ready()) return;
    await new Promise((r) => setTimeout(r, 30));
  }
  throw new Error("It never happened");
};

describe("asking on the website", () => {
  it("deletes everything once the link is opened and they say yes, and nothing before", async () => {
    const a = await shop("Gone Soon", "instagram", "tiktok");
    const other = await shop("Still Here", "instagram");
    await s.act(a.token, { type: "ask", text: "a private question" });
    expect((await ask(a.email)).status).toBe(204);
    const token = await link(a.email);
    expect(await exists(a.id)).toBe(true);
    const done = await confirm(token);
    expect(done.status).toBe(200);
    for (const t of ["users", "posts", "leads", "messages", "events", "connections", "sends", "photos"]) expect(await count(t, a.id), t).toBe(0);
    expect(await exists(a.id)).toBe(false);
    expect((await s.call("GET", "/auth/me", { token: a.token })).status).toBe(401);
    expect((await look(done.body.code)).body).toMatchObject({ code: done.body.code, from: "form", status: "done" });
    // TikTok hears about it after everything is saved.
    await until(async () => s.outside.box.asked.includes("POST open.tiktokapis.com/v2/oauth/revoke/"));
    // Nobody else's.
    expect((await s.open(other.token)).accounts.instagram).toBe("on");
    // The email can join again.
    expect((await s.signUp("Back Again", a.email, false)).token).toBeTruthy();
  });
  it("keeps nothing about who asked", async () => {
    const a = await shop();
    await ask(a.email);
    const { body } = await confirm(await link(a.email));
    const row = (await s.db.pool.query("select * from deletion_requests where code = $1", [body.code])).rows[0];
    expect(row).toMatchObject({ email: null, person_id: null });
    expect(JSON.stringify((await look(body.code)).body)).not.toContain(a.email);
    expect(JSON.stringify(await list("filter=all"))).not.toContain(a.email);
  });
  it("opens the same answer when the link is used again, and deletes nothing twice", async () => {
    const a = await shop();
    await ask(a.email);
    const token = await link(a.email);
    const both = await Promise.all([confirm(token), confirm(token)]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect(both[0]!.body.code).toBe(both[1]!.body.code);
    const back = await s.signUp("New Start", a.email);
    expect((await confirm(token)).status).toBe(200);
    expect((await s.open(back.token)).business.name).toBe("New Start");
  });
  it("says the same to strangers, and sends admins and unknown emails nothing", async () => {
    const before = s.post.box.emails.length;
    expect((await ask("nobody@example.com")).status).toBe(204);
    expect((await ask(boss.email)).status).toBe(204);
    await new Promise((r) => setTimeout(r, 200));
    expect(s.post.box.emails).toHaveLength(before);
    expect((await list("filter=all")).total).toBe(0);
    expect((await ask("not an email")).status).toBe(400);
  });
  it("makes an old link useless when a new one is sent, when it is late, and when it is made up", async () => {
    const a = await shop();
    await ask(a.email);
    const first = await link(a.email);
    await ask(a.email);
    const second = await link(a.email, 1);
    expect((await confirm(first)).status).toBe(410);
    expect((await list("filter=all")).total).toBe(1);
    await s.db.pool.query("update deletion_requests set link_until = now() - interval '1 second'");
    expect((await confirm(second)).status).toBe(410);
    expect((await confirm("x".repeat(43))).status).toBe(410);
    expect(await exists(a.id)).toBe(true);
  });
  it("sends at most five links an hour", async () => {
    const a = await shop();
    for (let i = 0; i < 5; i++) {
      await ask(a.email);
      await link(a.email, i);
    }
    await ask(a.email);
    await new Promise((r) => setTimeout(r, 200));
    expect(s.post.to(a.email).filter((e) => /Delete your/.test(e.subject))).toHaveLength(5);
  });
  it("reaches a business an admin removed earlier", async () => {
    const a = await shop();
    await s.call("POST", `/admin/businesses/${a.id}`, { token: boss.token, body: { type: "remove" } });
    await ask(a.email);
    expect((await confirm(await link(a.email))).status).toBe(200);
    expect(await exists(a.id)).toBe(false);
  });
  it("keeps what the writing cost, with nothing to say whose it was", async () => {
    const a = await shop();
    await s.db.pool.query("insert into uses (business_id, key, kind, status, model, cost, result) values ($1, gen_random_uuid(), 'chat', 'done', 'm', 34567, '{\"said\":\"private words\"}')", [a.id]);
    await ask(a.email);
    await confirm(await link(a.email));
    expect((await s.db.pool.query("select business_id, result from uses where cost = 34567")).rows).toEqual([{ business_id: null, result: null }]);
    expect((await s.call("GET", "/admin/writing", { token: boss.token })).body.spent).toBeGreaterThanOrEqual(34567);
  });
});

describe("from their account", () => {
  const mine = (token: string | undefined, password = "") => s.call("POST", "/deletion/mine", { ...(token && { token }), body: { password } });
  it("takes the right password, even when the account is stopped", async () => {
    const a = await shop();
    expect((await mine(a.token, "not my password")).status).toBe(400);
    expect(await exists(a.id)).toBe(true);
    await s.call("POST", `/admin/businesses/${a.id}`, { token: boss.token, body: { type: "stop" } });
    await ask(a.email);
    await link(a.email);
    const r = await mine(a.token, PASSWORD);
    expect((await look(r.body.code)).body).toMatchObject({ from: "account", status: "done" });
    expect(await exists(a.id)).toBe(false);
    // The link they asked for before is settled too, and their email isn't left in it.
    expect((await s.db.pool.query("select from deletion_requests where email is not null")).rowCount).toBe(0);
  });
  it("works in a sample, and an admin never sees it", async () => {
    const { token } = (await s.call("POST", "/auth/sample")).body;
    const r = await mine(token);
    expect((await look(r.body.code)).body.status).toBe("done");
    expect((await s.call("GET", "/auth/me", { token })).status).toBe(401);
    expect((await list("filter=all")).total).toBe(0);
  });
  it("is only for owners", async () => {
    expect((await mine(undefined)).status).toBe(401);
    expect((await mine(boss.token, "the admin password")).status).toBe(403);
  });
});

describe("from Instagram and Facebook", () => {
  const person = () => s.outside.box.people as { instagram: string; facebook: string };
  it("deletes what came from that person’s account, and leaves the business and its other accounts", async () => {
    const a = await shop("Ada Homes", "instagram", "facebook");
    await s.act(a.token, { type: "post.approve", id: "p1", version: 1 });
    await s.send();
    await s.act(a.token, { type: "post.approve", id: "p2", version: 1 });
    person().facebook = "10200000000000002";
    const b = await shop("Someone Else", "facebook");
    const r = await meta("facebook", s.outside.signed("10200000000000001"));
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ url: `http://web.test/delete-my-data/${r.body.confirmation_code}`, confirmation_code: expect.stringMatching(/^[A-Z0-9]{12}$/) });
    const ws = await s.open(a.token);
    expect(ws.accounts).toMatchObject({ instagram: "on", facebook: "off" });
    expect(ws.names.facebook).toBeUndefined();
    const on = (post: string, platform: string) => ws.sends.find((x) => x.post === post && x.platform === platform)!;
    expect(on("p1", "facebook")).toMatchObject({ status: "sent", link: null });
    expect(on("p1", "instagram").link).toBeTruthy();
    expect(on("p2", "facebook").status).toBe("stopped");
    expect(on("p2", "instagram").status).toBe("waiting");
    expect((await s.db.pool.query("select from sends where business_id = $1 and platform = 'facebook' and (outside_id is not null or detail is not null or link is not null)", [a.id])).rowCount).toBe(0);
    expect((await s.open(b.token)).accounts.facebook).toBe("on");
    expect((await look(r.body.confirmation_code)).body).toMatchObject({ from: "facebook", status: "done" });
  });
  it("knows an Instagram account by either of its numbers", async () => {
    for (const id of ["27100000000000001", "17841400000000001"]) {
      const a = await shop("Ada Homes", "instagram");
      await meta("instagram", s.outside.signed(id));
      expect((await s.open(a.token)).accounts.instagram, id).toBe("off");
    }
  });
  it("refuses anything Meta didn’t sign", async () => {
    const a = await shop("Ada Homes", "facebook");
    const good = s.outside.signed(person().facebook);
    const forged = Buffer.from(JSON.stringify({ algorithm: "HMAC-SHA256", user_id: person().facebook })).toString("base64url");
    for (const bad of [s.outside.signed(person().facebook, { secret: "wrong" }), `${good.split(".")[0]}.${forged}`, `.${forged}`, forged, "", ".", s.outside.signed(person().facebook, { algorithm: "none" }), s.outside.signed("")]) expect((await meta("facebook", bad)).status, bad).toBe(400);
    expect((await meta("tiktok", good)).status).toBe(400);
    expect((await s.call("POST", "/deletion/from/facebook", { body: {} })).status).toBe(400);
    expect((await s.open(a.token)).accounts.facebook).toBe("on");
    expect((await list("filter=all")).total).toBe(0);
  });
  it("treats the same message as one request, and never touches an account connected after it", async () => {
    const a = await shop("Ada Homes", "facebook");
    const signed = s.outside.signed(person().facebook);
    const [one, two] = await Promise.all([meta("facebook", signed), meta("facebook", signed)]);
    expect(one!.body).toEqual(two!.body);
    await s.db.pool.query("update deletion_requests set asked_at = now()");
    await s.connect(a.token, "facebook");
    expect((await meta("facebook", signed)).body).toEqual(one!.body);
    // An older message we hadn't seen, for someone who has connected again since.
    const old = await meta("facebook", s.outside.signed(person().facebook, { at: Date.now() / 1000 - 3600 }));
    expect((await look(old.body.confirmation_code)).body.status).toBe("nothing");
    expect((await s.open(a.token)).accounts.facebook).toBe("on");
  });
  it("answers with a code when we have nothing of theirs", async () => {
    const r = await meta("instagram", s.outside.signed("5"));
    expect(r.status).toBe(200);
    expect((await look(r.body.confirmation_code)).body.status).toBe("nothing");
  });
  it("asks the owner about a post that was on its way, and never sends it again by itself", async () => {
    const a = await shop("Ada Homes", "facebook");
    await s.act(a.token, { type: "post.approve", id: "p1", version: 1 });
    await s.db.pool.query("update sends set status = 'sending', step = 'out', lease = gen_random_uuid(), lease_until = now() + interval '3 minutes', started_at = now() where business_id = $1", [a.id]);
    await meta("facebook", s.outside.signed(person().facebook));
    const find = async () => (await s.open(a.token)).sends.find((x) => x.platform === "facebook")!.status;
    expect(await find()).toBe("unsure");
    await s.connect(a.token, "facebook");
    await s.send();
    expect(await find()).toBe("unsure");
    expect(s.outside.box.posts).toHaveLength(0);
  });
  it("keeps a request that broke, tells the admin, and finishes it when they say so", async () => {
    const a = await shop("Ada Homes", "facebook");
    const broken = vi.spyOn(Deletions.prototype as any, "release").mockRejectedValueOnce(new Error("database away"));
    const r = await meta("facebook", s.outside.signed(person().facebook));
    broken.mockRestore();
    expect(r.status).toBe(200);
    const code = r.body.confirmation_code;
    expect((await look(code)).body.status).toBe("asked");
    expect((await s.overview(boss.token)).attention.deletions).toBe(1);
    expect((await decide("refuse", code)).status).toBe(409);
    expect((await decide("delete", code)).body.said).toBe("Deleted.");
    expect((await s.open(a.token)).accounts.facebook).toBe("off");
    expect((await s.overview(boss.token)).attention.deletions).toBe(0);
  });
});

describe("disconnecting", () => {
  it("leaves nothing a later request couldn’t find, and never sends a finished draft again", async () => {
    const a = await shop("Ada Homes", "facebook", "tiktok");
    await s.act(a.token, { type: "post.approve", id: "p1", version: 1 });
    await s.send();
    for (const p of ["facebook", "tiktok"]) expect((await s.call("POST", `/accounts/${p}/disconnect`, { token: a.token })).status).toBe(200);
    expect((await s.db.pool.query("select from sends where business_id = $1 and (outside_id is not null or link is not null)", [a.id])).rowCount).toBe(0);
    const before = s.outside.box.posts.length;
    await s.connect(a.token, "tiktok");
    await s.send();
    expect(s.outside.box.posts).toHaveLength(before);
  });
});

describe("the admin", () => {
  it("is told only about people our email didn’t reach, and can delete or turn them down", async () => {
    const [a, b, c] = [await shop(), await shop(), await shop()];
    await ask(c.email);
    await link(c.email);
    await until(async () => (await s.db.pool.query("select from deletion_requests where emailed")).rowCount === 1);
    s.post.box.answer = 422;
    await ask(a.email);
    await ask(b.email);
    await until(async () => (await s.db.pool.query("select from emails where kind = 'delete_link' and status = 'failed'")).rowCount === 2);
    const page = await list("sort=oldest");
    expect(page.items.map((x: { who: string }) => x.who).sort()).toEqual([a.email, b.email].sort());
    expect((await s.overview(boss.token)).attention.deletions).toBe(2);
    expect((await list("filter=all")).total).toBe(3);
    const codeOf = (email: string) => page.items.find((x: { who: string }) => x.who === email).code;
    expect((await decide("delete", codeOf(a.email))).status).toBe(200);
    expect(await exists(a.id)).toBe(false);
    expect((await decide("refuse", codeOf(b.email))).body.said).toBe("Turned down.");
    expect(await exists(b.id)).toBe(true);
    expect((await look(codeOf(b.email))).body.status).toBe("refused");
    expect((await decide("delete", codeOf(b.email))).status).toBe(409);
    expect((await decide("delete", "222222222222")).status).toBe(404);
    const notes = JSON.stringify((await s.call("GET", "/admin/history", { token: boss.token })).body);
    expect(notes).toContain(`Turned down deletion request ${codeOf(b.email)}`);
    expect(notes).not.toContain(a.email);
  });
});

it("explains a code that isn’t one", async () => {
  for (const code of ["222222222222", "nonsense", "%27%20or%201=1"]) expect((await look(code)).status).toBe(404);
});
