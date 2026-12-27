import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Platform, Workspace } from "@10rota/shared";
import { readConfig } from "../src/config";
import { seal, unseal } from "../src/seal";
import { server } from "./server";

let s: Awaited<ReturnType<typeof server>>;
let boss: Awaited<ReturnType<typeof s.admin>>;
const logged: string[] = [];
beforeAll(async () => {
  s = await server({ accounts: true });
  boss = await s.admin();
  vi.spyOn(console, "error").mockImplementation((...a) => void logged.push(a.map(String).join(" ")));
});
afterAll(() => s?.stop());
beforeEach(async () => {
  Object.assign(s.outside.box, { posts: [], asked: [], next: {}, scope: null, pages: [{ id: "101", name: "Ada Homes" }] });
  // Each test starts with nothing left over to send.
  await s.db.pool.query("update sends set status = 'stopped' where status in ('waiting','sending','inbox','failed','unsure')");
  await s.db.pool.query("delete from connections");
  await s.db.pool.query(`update settings set sending = '{"instagram":true,"facebook":true,"tiktok":true}'`);
});

const shop = async (...on: Platform[]) => {
  const owner = await s.signUp("Ada Homes");
  for (const p of on) expect((await s.connect(owner.token, p)).status).toBe(200);
  const { body } = await s.call("GET", "/workspace", { token: owner.token });
  return { ...owner, id: body.id as string };
};
const approve = (token: string, id = "p1", more = {}) => s.act(token, { type: "post.approve", id, version: 1, ...more });
const at = (ws: Workspace, platform: Platform, post = "p1") => ws.sends.find((x) => x.post === post && x.platform === platform);
const status = (ws: Workspace, post = "p1") => ws.posts.find((p) => p.id === post)!.status;
const posted = (platform: Platform) => s.outside.box.posts.filter((p: { platform: string }) => p.platform === platform).length;

describe("connecting", () => {
  it("connects each platform and shows its name, never its key", async () => {
    const a = await shop("instagram", "facebook", "tiktok");
    const { body } = await s.call("GET", "/workspace", { token: a.token });
    expect(body.ws.accounts).toEqual({ instagram: "on", facebook: "on", tiktok: "on" });
    expect(body.ws.names).toEqual({ instagram: "@adahomes", facebook: "Ada Homes", tiktok: "Ada Homes" });
    expect(JSON.stringify(body)).not.toMatch(/-token-|refresh/);
    const { rows } = await s.db.pool.query("select token, refresh from connections where business_id = $1", [a.id]);
    for (const r of rows) expect(r.token.toString("latin1") + (r.refresh?.toString("latin1") ?? "")).not.toMatch(/-token-|-refresh-/);
  });
  it("takes a sign-in once, from the person who started it, for the same platform", async () => {
    const a = await shop();
    const b = await shop();
    const start = async () => s.outside.allow((await s.call("POST", "/accounts/instagram/connect", { token: a.token, body: {} })).body.url);
    const finish = (token: string, body: unknown, p = "instagram") => s.call("POST", `/accounts/${p}/finish`, { token, body });
    let back = await start();
    expect((await finish(b.token, back)).status).toBe(410);
    expect((await finish(a.token, back, "tiktok")).status).toBe(410);
    expect((await finish(a.token, back)).status).toBe(200);
    expect((await finish(a.token, back)).status).toBe(410);
    back = await start();
    await s.db.pool.query("update connect_tries set expires_at = now() - interval '1 second'");
    expect((await finish(a.token, back)).status).toBe(410);
    expect((await finish(a.token, { code: "x", state: "s".repeat(43) })).status).toBe(410);
  });
  it("says what to do when posting was left out, and saves nothing", async () => {
    const a = await shop();
    s.outside.box.scope = "instagram_business_basic";
    const r = await s.connect(a.token, "instagram");
    expect(r.status).toBe(502);
    expect(r.body.error).toContain("leave every box ticked");
    expect((await s.open(a.token)).accounts.instagram).toBe("off");
  });
  it("asks which Page when there are several, and only takes one they manage", async () => {
    const a = await shop();
    s.outside.box.pages = [{ id: "101", name: "Ada Homes" }, { id: "102", name: "Ada Kitchens" }];
    const { url } = (await s.call("POST", "/accounts/facebook/connect", { token: a.token, body: { post: "p1" } })).body;
    const back = await s.outside.allow(url);
    const r = await s.call("POST", "/accounts/facebook/finish", { token: a.token, body: back });
    expect(r.body).toEqual({ post: "p1", pages: s.outside.box.pages });
    expect((await s.call("GET", `/accounts/facebook/pages?state=${back.state}`, { token: a.token })).body.pages).toHaveLength(2);
    expect((await s.call("GET", `/accounts/facebook/pages?state=${back.state}`, { token: (await shop()).token })).status).toBe(410);
    const chosen = await s.call("POST", "/accounts/facebook/page", { token: a.token, body: { state: back.state, page: "102" } });
    expect(chosen.body).toEqual({ name: "Ada Kitchens", post: "p1" });
    expect((await s.open(a.token)).names.facebook).toBe("Ada Kitchens");
    s.outside.box.pages = [];
    expect((await s.connect(a.token, "facebook")).body.error).toContain("couldn’t find a Page");
  });
  it("needs a confirmed email, an owner, and a platform we know", async () => {
    const fresh = await s.signUp("New", undefined, false);
    expect((await s.call("POST", "/accounts/instagram/connect", { token: fresh.token, body: {} })).status).toBe(403);
    expect((await s.call("POST", "/accounts/instagram/connect", { token: boss.token, body: {} })).status).toBe(403);
    expect((await s.call("POST", "/accounts/instagram/connect", { body: {} })).status).toBe(401);
    expect((await s.call("POST", "/accounts/myspace/connect", { token: (await shop()).token, body: {} })).status).toBe(400);
  });
  it("disconnects: forgets the key, tells TikTok, calls off what was waiting", async () => {
    const a = await shop("tiktok", "instagram");
    await approve(a.token);
    expect((await s.call("POST", "/accounts/tiktok/disconnect", { token: a.token })).status).toBe(200);
    expect(s.outside.box.asked).toContain("POST open.tiktokapis.com/v2/oauth/revoke/");
    expect((await s.db.pool.query("select from connections where business_id = $1 and platform = 'tiktok'", [a.id])).rowCount).toBe(0);
    await s.send();
    expect(posted("tiktok")).toBe(0);
    expect(posted("instagram")).toBe(1);
  });
  it("opens only for the business it was locked for", () => {
    const key = Buffer.alloc(32, 7);
    const locked = seal(key, "one:instagram", "secret");
    expect(unseal(key, "one:instagram", locked)).toBe("secret");
    expect(() => unseal(key, "two:instagram", locked)).toThrow();
    expect(() => unseal(Buffer.alloc(32, 8), "one:instagram", locked)).toThrow();
  });
});

describe("sending", () => {
  it("posts to all three when due, not before, and leaves TikTok for the owner’s last tap", async () => {
    const a = await shop("instagram", "facebook", "tiktok");
    await approve(a.token);
    await s.sender.tick();
    expect(s.outside.box.posts).toEqual([]);
    await s.send();
    const ws = await s.open(a.token);
    expect(at(ws, "instagram")).toMatchObject({ status: "sent", link: expect.stringContaining("http") });
    expect(at(ws, "facebook")!.link).toContain("facebook.com/101_");
    expect(at(ws, "tiktok")!.status).toBe("inbox");
    expect(status(ws)).toBe("sent");
    expect(s.outside.box.posts.map((p: any) => p.caption)).toEqual(Array(3).fill(ws.posts[0]!.caption));
    expect(s.outside.box.posts[0].image).toMatch(/^http:\/\/web\.test\/photos\/send\/.+\.jpg$/);
    // The owner posts it in TikTok, and we notice.
    for (const d of s.outside.box.drafts.values()) d.status = "PUBLISH_COMPLETE";
    await s.send(2);
    expect(status(await s.open(a.token))).toBe("published");
  });
  it("sends only where the owner said", async () => {
    const a = await shop("instagram", "facebook");
    await approve(a.token, "p1", { to: ["facebook"] });
    await s.send();
    expect([posted("instagram"), posted("facebook")]).toEqual([0, 1]);
  });
  it("never posts twice when many workers look at once", async () => {
    const a = await shop("instagram", "facebook", "tiktok");
    for (const id of ["p1", "p2", "p3"]) await approve(a.token, id);
    await s.db.pool.query("update sends set due_at = now() where status = 'waiting'");
    for (let i = 0; i < 8; i++) {
      await s.db.pool.query("update sends set next_at = least(next_at, now())");
      await Promise.all(Array.from({ length: 6 }, () => s.sender.tick()));
    }
    expect([posted("instagram"), posted("facebook"), posted("tiktok")]).toEqual([3, 3, 3]);
  });
  it("finds a post that went out while the platform stopped answering", async () => {
    const a = await shop("instagram", "facebook");
    Object.assign(s.outside.box.next, { publish: ["lost"], post: ["lost"] });
    await approve(a.token);
    await s.send();
    expect([posted("instagram"), posted("facebook")]).toEqual([1, 1]);
    expect(status(await s.open(a.token))).toBe("published");
  });
  it("carries on after the server stops half way, without posting again", async () => {
    const a = await shop("facebook");
    await approve(a.token);
    s.outside.box.next.post = ["lost"];
    await s.db.pool.query("update sends set due_at = now()");
    await s.sender.tick();
    // As if it had died right after: still held, then the hold runs out.
    await s.db.pool.query("update sends set status = 'sending', lease = gen_random_uuid(), lease_until = now() + interval '1 minute', next_at = null where business_id = $1", [a.id]);
    await s.sender.tick();
    expect(at(await s.open(a.token), "facebook")!.status).toBe("sending");
    await s.db.pool.query("update sends set lease_until = now() - interval '1 second' where business_id = $1", [a.id]);
    await s.send();
    expect(posted("facebook")).toBe(1);
    expect(at(await s.open(a.token), "facebook")!.status).toBe("sent");
  });
  it("asks the owner when it can’t tell, and doesn’t try again by itself", async () => {
    const a = await shop("facebook", "tiktok");
    Object.assign(s.outside.box.next, { post: ["dropped"], draft: ["lost"] });
    await approve(a.token);
    await s.send(12);
    const ws = await s.open(a.token);
    expect([at(ws, "facebook")!.status, at(ws, "tiktok")!.status, status(ws)]).toEqual(["unsure", "unsure", "failed"]);
    expect([posted("facebook"), posted("tiktok")]).toEqual([0, 1]);
    // One email, though two platforms need them.
    await s.post.next(a.email, /Did it go out/);
    expect(s.post.to(a.email).filter((e) => /Did it go out/.test(e.subject))).toHaveLength(1);
    await s.act(a.token, { type: "post.posted", id: "p1", platform: "tiktok" });
    await s.act(a.token, { type: "post.retry", id: "p1", platform: "facebook" });
    await s.send();
    expect([posted("facebook"), posted("tiktok"), status(await s.open(a.token))]).toEqual([1, 1, "published"]);
  });
  it("doesn’t post twice when it is signed out before it could check what went out", async () => {
    const a = await shop("instagram", "facebook");
    Object.assign(s.outside.box.next, { publish: ["lost"], stage: ["fine", "signed_out"], post: ["lost"], find: ["signed_out"] });
    await approve(a.token);
    await s.send();
    let ws = await s.open(a.token);
    expect([at(ws, "instagram")!.status, at(ws, "facebook")!.status]).toEqual(["unsure", "unsure"]);
    expect(ws.accounts).toMatchObject({ instagram: "expired", facebook: "expired" });
    await s.connect(a.token, "instagram");
    await s.connect(a.token, "facebook");
    await s.send();
    ws = await s.open(a.token);
    expect([at(ws, "instagram")!.status, at(ws, "facebook")!.status]).toEqual(["unsure", "unsure"]);
    expect([posted("instagram"), posted("facebook")]).toEqual([1, 1]);
  });
  it("waits and tries again when a platform is busy, then gives up in plain words", async () => {
    const a = await shop("facebook");
    s.outside.box.next.post = ["busy", "busy"];
    await approve(a.token);
    await s.send();
    expect(posted("facebook")).toBe(1);
    s.outside.box.next.post = Array(20).fill("busy");
    await approve(a.token, "p2");
    await s.send(12);
    expect(at(await s.open(a.token), "facebook", "p2")).toMatchObject({ status: "failed", why: "down" });
    expect(posted("facebook")).toBe(1);
  });
  it("tells the owner once when signed out, then sends what was missed once they are back", async () => {
    const a = await shop("instagram", "facebook");
    s.outside.box.next.prepare = ["signed_out"];
    await approve(a.token);
    await s.send();
    let ws = await s.open(a.token);
    expect(ws.accounts.instagram).toBe("expired");
    expect(at(ws, "instagram")).toMatchObject({ status: "failed", why: "signed_out" });
    await s.post.next(a.email, /Instagram has signed you out/);
    expect((await s.db.pool.query("select token from connections where business_id = $1 and platform = 'instagram'", [a.id])).rows[0].token).toBeNull();
    await s.connect(a.token, "instagram");
    await s.send();
    ws = await s.open(a.token);
    expect([posted("instagram"), posted("facebook"), status(ws)]).toEqual([1, 1, "published"]);
    expect(s.post.to(a.email).filter((e) => /signed you out/.test(e.subject))).toHaveLength(1);
  });
  it("names the problem for a refused picture and a full inbox", async () => {
    const a = await shop("instagram", "tiktok");
    Object.assign(s.outside.box.next, { prepare: ["picture"], draft: ["limit"] });
    await approve(a.token);
    await s.send();
    const ws = await s.open(a.token);
    expect([at(ws, "instagram")!.why, at(ws, "tiktok")!.why]).toEqual(["picture", "limit"]);
  });
  it("holds everything while staff are paused, the account is stopped or the platform is off", async () => {
    const a = await shop("facebook");
    await approve(a.token);
    const rest = async (off: () => Promise<unknown>, on: () => Promise<unknown>) => {
      await off();
      await s.send(2);
      expect(posted("facebook")).toBe(0);
      await on();
    };
    await rest(() => s.act(a.token, { type: "staff.pause", paused: true }), () => s.act(a.token, { type: "staff.pause", paused: false }));
    const change = (type: string) => s.call("POST", `/admin/businesses/${a.id}`, { token: boss.token, body: { type } });
    await rest(() => change("stop"), () => change("open"));
    const flip = (on: boolean) => s.call("POST", "/admin/accounts", { token: boss.token, body: { type: "switch", platform: "facebook", on } });
    await rest(() => flip(false), () => flip(true));
    await s.send(2);
    expect(posted("facebook")).toBe(1);
  });
  it("doesn’t post at an odd hour when it is more than 12 hours late", async () => {
    const a = await shop("facebook");
    await approve(a.token);
    await s.db.pool.query("update sends set due_at = now() - interval '13 hours' where status = 'waiting'");
    await s.sender.tick();
    expect(at(await s.open(a.token), "facebook")).toMatchObject({ status: "failed", why: "late" });
    await s.act(a.token, { type: "post.retry", id: "p1", platform: "facebook" });
    await s.send();
    expect(posted("facebook")).toBe(1);
  });
  it("never sends words the owner didn’t approve", async () => {
    const a = await shop("facebook");
    await approve(a.token);
    await s.act(a.token, { type: "post.edit", id: "p1", caption: "Changed after approving" });
    await s.send();
    // Even if a send were wrongly left waiting.
    await s.db.pool.query("update sends set status = 'waiting', due_at = now() where business_id = $1", [a.id]);
    await s.send();
    expect(posted("facebook")).toBe(0);
  });
  it("makes a new TikTok key before the old one runs out, and keeps the newest", async () => {
    const a = await shop("tiktok");
    await approve(a.token);
    await s.db.pool.query("update connections set expires_at = now() + interval '1 minute' where business_id = $1", [a.id]);
    await s.send();
    expect(posted("tiktok")).toBe(1);
    await s.db.pool.query("update connections set expires_at = now() where business_id = $1", [a.id]);
    await approve(a.token, "p2");
    await s.send();
    expect(posted("tiktok")).toBe(2);
    // The refresh key itself has died.
    s.outside.box.refresh.clear();
    await s.db.pool.query("update connections set expires_at = now() where business_id = $1", [a.id]);
    await approve(a.token, "p3");
    await s.send();
    expect((await s.open(a.token)).accounts.tiktok).toBe("expired");
  });
  it("renews Instagram before its 60 days are up", async () => {
    const a = await shop("instagram");
    await s.db.pool.query("update connections set expires_at = now() + interval '5 days', connected_at = now() - interval '55 days' where business_id = $1", [a.id]);
    await s.sender.renewInstagram();
    const { rows } = await s.db.pool.query("select expires_at > now() + interval '50 days' as fresh from connections where business_id = $1", [a.id]);
    expect(rows[0].fresh).toBe(true);
  });
  it("lends a private photo to the platform only while its post is going out", async () => {
    const a = await shop("facebook");
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(50)]);
    const { rows } = await s.db.pool.query("insert into photos (business_id, data) values ($1, $2) returning id", [a.id, jpeg]);
    await s.db.pool.query("update posts set data = jsonb_set(data, '{image}', to_jsonb($2::text)) where business_id = $1 and id = 'p1'", [a.id, `/me/photos/${rows[0].id}`]);
    await approve(a.token);
    const pic = async () => (await s.db.pool.query("select pic from sends where business_id = $1", [a.id])).rows[0].pic;
    const get = async (p: string) => (await fetch(`${s.base}/picture/${p}`, { headers: { "x-web-key": "k".repeat(40) } })).status;
    expect(await get(await pic())).toBe(404);
    await s.send();
    expect(s.outside.box.posts[0].image).toBe(`http://web.test/p/${await pic()}.jpg`);
    expect(await get(await pic())).toBe(200);
    await s.db.pool.query("update sends set at = now() - interval '2 hours' where business_id = $1", [a.id]);
    expect(await get(await pic())).toBe(404);
    expect(await get("nonsense")).toBe(404);
  });
});

describe("the sample shop", () => {
  it("connects and posts without a single call outside", async () => {
    const { token } = (await s.call("POST", "/auth/sample")).body;
    const r = await s.call("POST", "/accounts/tiktok/connect", { token, body: {} });
    expect(r.body).toEqual({ name: "@ada.homes", post: null });
    await approve(token, "d1");
    await s.send();
    const ws = await s.open(token);
    expect(["instagram", "facebook", "tiktok"].map((p) => at(ws, p as Platform, "d1")!.status)).toEqual(["sent", "sent", "inbox"]);
    expect(at(ws, "tiktok", "d6")!.status).toBe("inbox");
    await s.call("POST", "/accounts/facebook/disconnect", { token });
    expect(s.outside.box.asked).toEqual([]);
  });
});

describe("keeping businesses apart", () => {
  it("hides sends and keys from what an owner runs as", async () => {
    const a = await shop("facebook");
    const b = await shop("facebook");
    await approve(a.token);
    const seen = await s.db.business(b.id, async (tx) => (await tx.query("select business_id from sends union all select business_id from connections")).rows);
    expect(seen).toEqual([{ business_id: b.id }]);
    for (const sql of ["select token from connections", "select refresh from connections", "select * from connect_tries", "update connections set status = 'on'", "select writing_cents from settings"])
      await expect(s.db.business(b.id, (tx) => tx.query(sql)), sql).rejects.toThrow(/permission denied/);
    await expect(s.db.business(b.id, (tx) => tx.query("update sends set status = 'stopped' where business_id = $1 returning 1", [a.id]).then((r) => r.rowCount))).resolves.toBe(0);
  });
});

describe("the admin side", () => {
  const list = async (more = "") => (await s.call("GET", `/admin/accounts?${more}`, { token: boss.token })).body;
  const doIt = (body: unknown, token = boss.token) => s.call("POST", "/admin/accounts", { token, body });
  it("is closed to everyone else", async () => {
    const a = await shop();
    for (const token of [a.token, (await s.call("POST", "/auth/sample")).body.token]) {
      expect((await s.call("GET", "/admin/accounts", { token })).status).toBe(403);
      expect((await doIt({ type: "switch", platform: "tiktok", on: false }, token)).status).toBe(403);
    }
    expect((await s.call("GET", "/admin/accounts")).status).toBe(401);
  });
  it("shows who is signed out and what didn’t go, never the words, and counts them", async () => {
    const a = await shop("instagram", "facebook", "tiktok");
    Object.assign(s.outside.box.next, { prepare: ["signed_out"], post: ["refused"], draft: ["lost"] });
    await approve(a.token);
    await s.send();
    const { list: l, platforms } = await list();
    expect(l.items.map((i: any) => [i.platform, i.what, i.why]).sort()).toEqual([["facebook", "failed", "refused"], ["instagram", "signed_out", null], ["tiktok", "unsure", "unsure"]]);
    expect(JSON.stringify(l)).not.toContain((await s.open(a.token)).posts[0]!.caption.slice(0, 20));
    expect(platforms).toContainEqual({ platform: "instagram", state: "on", connected: 0 });
    expect((await s.overview(boss.token)).attention.accounts).toBe(3);
    expect((await list("filter=all")).list.total).toBe(3);
    expect((await list("search=50%25")).list.total).toBe(0);
    expect(l.items.find((i: any) => i.platform === "tiktok").canCheck).toBe(false);
    const id = (p: string) => l.items.find((i: any) => i.platform === p).id;

    expect((await doIt({ type: "email", id: id("instagram") })).status).toBe(409);
    await s.db.pool.query("update connections set emailed_at = now() - interval '2 days'");
    expect((await doIt({ type: "email", id: id("instagram") })).body.said).toBe("Email sent.");

    expect((await doIt({ type: "check", id: id("tiktok") })).status).toBe(409);
    expect((await doIt({ type: "again", id: id("tiktok") })).status).toBe(409);
    expect((await doIt({ type: "again", id: id("facebook") })).status).toBe(200);
    await s.send();
    expect(posted("facebook")).toBe(1);
    expect((await doIt({ type: "again", id: id("facebook") })).status).toBe(409);
    const history = (await s.call("GET", "/admin/history?search=Ada", { token: boss.token })).body.items.map((h: any) => h.text);
    expect(history).toEqual(expect.arrayContaining(["Emailed them that Instagram signed them out", "Sent a post to Facebook again"]));
    for (const bad of ["nonsense", "a:x:instagram", `s:${a.id}:facebook:p9`]) expect((await doIt({ type: "again", id: bad })).status, bad).toBeGreaterThanOrEqual(400);
  });
  it("checks one we weren’t sure about and settles it", async () => {
    const a = await shop("facebook");
    Object.assign(s.outside.box.next, { post: ["lost"], find: Array(5).fill("dropped") });
    await approve(a.token);
    await s.send(12);
    expect(at(await s.open(a.token), "facebook")!.status).toBe("unsure");
    s.outside.box.next = {};
    const { items } = (await list()).list;
    expect(items[0].canCheck).toBe(true);
    expect((await doIt({ type: "check", id: items[0].id })).status).toBe(200);
    await s.send(2);
    expect([posted("facebook"), at(await s.open(a.token), "facebook")!.status]).toEqual([1, "sent"]);
  });
  it("forgets the keys of a business that is removed", async () => {
    const a = await shop("facebook");
    await approve(a.token);
    await s.call("POST", `/admin/businesses/${a.id}`, { token: boss.token, body: { type: "remove" } });
    expect((await s.db.pool.query("select from connections where business_id = $1", [a.id])).rowCount).toBe(0);
    await s.send();
    expect(posted("facebook")).toBe(0);
  });
});

describe("starting up", () => {
  const base = { DATABASE_URL: "postgres://x", WEB_KEY: "k".repeat(40), WEB_URL: "https://x.example" };
  it("refuses half a pair of keys, keys without a lock, and pretend platforms for real", () => {
    expect(() => readConfig({ ...base, INSTAGRAM_ID: "1" })).toThrow(/INSTAGRAM_SECRET/);
    expect(() => readConfig({ ...base, INSTAGRAM_ID: "1", INSTAGRAM_SECRET: "2" })).toThrow(/TOKENS_KEY/);
    expect(() => readConfig({ ...base, NODE_ENV: "production", PLATFORMS_URL: "http://127.0.0.1:1" })).toThrow(/PLATFORMS_URL/);
    expect(() => readConfig({ ...base, NODE_ENV: "production", SEND_EVERY: "0" })).toThrow(/SEND_EVERY/);
    expect(readConfig({ ...base, INSTAGRAM_ID: "1", INSTAGRAM_SECRET: "2", TOKENS_KEY: "ab".repeat(32) }).SEND_EVERY).toBe(15);
  });
  it("wrote no key in the log all the while", () => {
    expect(logged.length).toBeGreaterThan(5);
    expect(logged.join("\n")).not.toMatch(/-token-|-refresh-|local-secret|code-1/);
  });
});
