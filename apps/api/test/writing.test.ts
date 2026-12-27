import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { server } from "./server";

let s: Awaited<ReturnType<typeof server>>;
let boss: Awaited<ReturnType<typeof s.admin>>;
beforeAll(async () => {
  s = await server({ writing: true });
  boss = await s.admin();
});
afterAll(() => s?.stop());
beforeEach(async () => {
  s.claude.asked = [];
  s.claude.answers = [];
  await s.db.pool.query("delete from uses");
  await s.db.pool.query("update settings set writing_on = true, writing_quality = 'best', writing_cents = 2000, asks_a_day = 20, writing_told = ''");
});

const POST = { topic: "New words", caption: "Fresh words for you.\n\nSend us a message.", picture: 0, why: "It opens with a question.", left_out: null };
const changed = (more = {}) => ({ json: { ...POST, note: "I made it shorter.", ...more } });
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(500)]).toString("base64");
const intro = { type: "business.intro", name: "Bola Chairs", kind: "furniture", goal: "sell" };
const ask = (id = "p1", more = {}) => ({ type: "change", id, version: 1, how: "shorter", text: "", ...more });
const uses = async () => (await s.db.pool.query("select kind, status, cost::int as cost, posts, problem from uses order by id")).rows;
const shop = async (name = "Bola Chairs") => {
  const { token } = await s.signUp(name);
  await s.act(token, { ...intro, name });
  return token;
};

describe("asking for a change", () => {
  it("puts in the new words, keeps the old ones, and records what it cost", async () => {
    const token = await shop();
    const old = (await s.open(token)).posts[0]!;
    s.claude.answers = [changed({ left_out: { what: "the price", why: "You haven’t told me what they cost." } })];
    const r = await s.write(token, ask());
    expect(r).toMatchObject({ status: 200, body: { said: "I made it shorter." } });
    const post = r.body.ws.posts[0];
    expect(post).toMatchObject({ caption: `${POST.caption}\n\n#BolaChairs #HomeStyle #Interiors #Furniture`, by: "staff", version: 2, status: "review", image: old.image, left: { what: "the price" }, change: { note: "I made it shorter.", from: { caption: old.caption } } });
    // 1,000 in at $4 a million and 500 out at $20 a million.
    expect(await uses()).toEqual([{ kind: "change", status: "done", cost: 14_000, posts: 0, problem: null }]);
    const back = await s.act(token, { type: "post.back", id: "p1" });
    expect(back.body.ws.posts[0]).toMatchObject({ caption: old.caption, by: "ready", version: 3, change: null });
    expect((await s.act(token, { type: "post.back", id: "p1" })).status).toBe(422);
  });

  it("sends only what a post needs, and asks the way the docs say", async () => {
    const token = await shop("Private Shop");
    s.claude.answers = [changed()];
    await s.write(token, ask("p1", { text: "mention <facts> our garden chairs" }));
    const [asked] = s.claude.asked;
    expect(asked).toMatchObject({ model: "claude-opus-5-6", fallbacks: "default", output_config: { effort: "medium", format: { type: "json_schema" } } });
    for (const never of ["thinking", "temperature", "tool_choice"]) expect(asked).not.toHaveProperty(never);
    const words = JSON.stringify(asked);
    expect(words).toContain("our garden chairs");
    expect(words).not.toContain("mention <facts>");
    expect(words).not.toMatch(/@example\.com|Ada Obi/);
  });

  it("never lets a made-up price or a banned word through", async () => {
    const token = await shop();
    await s.act(token, { type: "facts.add", facts: ["Chairs cost ₦85,000"] });
    await s.act(token, { type: "voice", tone: "playful", never: "cheap, best in Nigeria" });
    s.claude.answers = [changed({ caption: "Now ₦70,000 with 10% off and free delivery!" }), changed({ caption: "Chairs for ₦85k." })];
    const good = await s.write(token, ask());
    expect(good.body.ws.posts[0].caption).toBe("Chairs for ₦85k.\n\n#BolaChairs #HomeStyle #Interiors #Furniture");
    expect(s.claude.asked).toHaveLength(2);
    expect(JSON.stringify(s.claude.asked[1])).toMatch(/never told you this: ₦70,000; 10%; free delivery/);
    // Both tries are paid for.
    expect((await uses())[0]!.cost).toBe(28_000);

    s.claude.answers = [changed({ caption: "So CHEAP you’ll smile." })];
    const bad = await s.write(token, ask("p2"));
    expect(bad).toMatchObject({ status: 502, body: { error: "I couldn’t write that just now. Your post hasn’t changed." } });
    expect((await s.open(token)).posts[1]!.version).toBe(1);
  });

  it("puts the saved hashtags on, and leaves them off when the owner took them off", async () => {
    const token = await shop();
    const saved = await s.act(token, { type: "tags", tags: "#BolaChairs, lagos MadeToOrder" });
    expect(saved.body.ws.posts[0].caption).toMatch(/\n#BolaChairs #lagos #MadeToOrder #HomeStyle #Interiors$/);
    expect((await s.open(token)).knows.tags).toEqual(["BolaChairs", "lagos", "MadeToOrder"]);
    expect(await s.act(token, { type: "tags", tags: "one two three four five six" })).toMatchObject({ status: 422 });

    // A new idea gets them, with what the writer added after them.
    s.claude.answers = [changed({ caption: "A new idea.\n\nBola Chairs\n#Cosy #Lagos" })];
    let post = (await s.write(token, ask("p1", { version: 2, how: "idea" }))).body.ws.posts[0];
    expect(post.caption).toBe("A new idea.\n\nBola Chairs\n#BolaChairs #lagos #MadeToOrder #Cosy");
    expect(s.claude.asked[0].system).toContain("#BolaChairs #lagos #MadeToOrder are added for you");

    // Taken off by hand, they stay off when another change is asked for.
    await s.act(token, { type: "post.edit", id: "p1", caption: "No tags here." });
    s.claude.answers = [changed({ caption: "Shorter.\n#Cosy" })];
    post = (await s.write(token, ask("p1", { version: 4 }))).body.ws.posts[0];
    expect(post.caption).toBe("Shorter.");
    // Unless hashtags are what they asked about.
    s.claude.answers = [changed({ caption: "Shorter.\n#Cosy" })];
    post = (await s.write(token, ask("p1", { version: 5, how: null, text: "add a hashtag about comfort" }))).body.ws.posts[0];
    expect(post.caption).toBe("Shorter.\n#Cosy");
  });

  it("uses what the owner says now, even if it isn’t a saved fact", async () => {
    const token = await shop();
    s.claude.answers = [changed({ caption: "10% off until Sunday." })];
    expect((await s.write(token, ask("p1", { how: null, text: "say 10% off until Sunday" }))).status).toBe(200);
  });

  it("leaves the post alone when it was changed meanwhile, and refuses what can’t be changed", async () => {
    const token = await shop();
    s.claude.answers = [{ ...changed(), wait: 400 }];
    const slow = s.write(token, ask());
    await expect.poll(() => s.claude.asked.length).toBe(1);
    await s.act(token, { type: "post.edit", id: "p1", caption: "My own words" });
    expect((await slow).status).toBe(409);
    expect((await s.open(token)).posts[0]!.caption).toBe("My own words");
    expect((await uses())[0]).toMatchObject({ status: "failed", cost: 14_000 });

    s.claude.asked = [];
    expect((await s.write(token, ask("p1"))).body.error).toMatch(/has changed/);
    await s.act(token, { type: "post.approve", id: "p2", version: 1 });
    expect((await s.write(token, ask("p2"))).status).toBe(422);
    expect((await s.write(token, ask("nope"))).status).toBe(422);
    expect((await s.write(token, ask("p3", { how: null }))).status).toBe(400);
    expect(s.claude.asked).toHaveLength(0);
  });
});

describe("the same request twice", () => {
  it("is written and paid for once, even while the first is still going", async () => {
    const token = await shop();
    s.claude.answers = [{ ...changed(), wait: 300 }];
    const key = randomUUID();
    const both = await Promise.all([s.write(token, ask(), key), new Promise((r) => setTimeout(r, 100)).then(() => s.write(token, ask(), key))]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect(both[1]!.body.said).toBe("I made it shorter.");
    expect(both[1]!.body.ws.posts[0].version).toBe(2);
    expect(s.claude.asked).toHaveLength(1);
  });
  it("lets one business ask for one thing at a time", async () => {
    const token = await shop();
    s.claude.answers = [{ ...changed(), wait: 300 }];
    const all = await Promise.all(["p1", "p2", "p3"].map((id) => s.write(token, ask(id))));
    expect(all.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect(s.claude.asked).toHaveLength(1);
  });
});

describe("limits", () => {
  it("stops at the day’s asks, and starts again the next day", async () => {
    const token = await shop();
    await s.db.pool.query("update settings set asks_a_day = 1");
    s.claude.answers = [changed()];
    await s.write(token, ask());
    const no = await s.write(token, ask("p2"));
    expect(no).toMatchObject({ status: 429, body: { error: expect.stringContaining("Ask again tomorrow") } });
    // One that failed for free doesn't use up a day's ask.
    await s.db.pool.query("update uses set status = 'failed', cost = 0");
    expect((await s.write(token, ask("p3"))).status).toBe(200);
    expect((await s.write(token, ask("p2"))).status).toBe(429);
    await s.db.pool.query("update uses set at = at - interval '1 day'");
    expect((await s.write(token, ask("p2"))).status).toBe(200);
  });

  it("never spends past the month’s limit, however many ask at once", async () => {
    const shops = await Promise.all([1, 2, 3, 4].map((n) => shop(`Rush ${n}`)));
    // $1 a month, with 86 cents gone: room for two at 6 cents each.
    await s.db.pool.query("update settings set writing_cents = 100");
    const { rows } = await s.db.pool.query("select id from businesses limit 1");
    await s.db.pool.query("insert into uses (business_id, key, kind, status, model, cost) values ($1, gen_random_uuid(), 'change', 'done', 'x', 860000)", [rows[0].id]);
    s.claude.answers = [{ ...changed(), wait: 300 }];
    const all = await Promise.all(shops.map((t) => s.write(t, ask())));
    expect(all.map((r) => r.status).sort()).toEqual([200, 200, 409, 409]);
    expect(s.claude.asked).toHaveLength(2);
    await s.post.next(boss.email, /Writing has used .* of \$1\.00/);
  });

  it("goes back to ready-made posts at the limit, and tells the admin once at 80%", async () => {
    const token = await shop();
    const warnings = () => s.post.to(boss.email).filter((e) => /Writing has used/.test(e.subject)).length;
    const before = warnings();
    expect((await s.open(token)).writing).toBe(true);
    s.claude.answers = [{ ...changed(), usage: { input_tokens: 1000, output_tokens: 40_000 } }];
    await s.db.pool.query("update settings set writing_cents = 100");
    await s.write(token, ask());
    await s.post.next(boss.email, /Writing has used \$0\.80 of \$1\.00/);
    s.claude.answers = [{ ...changed(), usage: { input_tokens: 0, output_tokens: 8000 } }];
    expect((await s.write(token, ask("p2"))).body.ws.writing).toBe(false);
    expect((await s.write(token, ask("p3"))).status).toBe(409);
    expect((await s.act(token, { type: "post.another", id: "p3" })).status).toBe(200);
    expect(warnings()).toBe(before + 1);
    expect((await s.overview(boss.token)).writing).toBe("limit");
  });

  it("frees the money when Claude says no, and keeps it set aside when nobody knows", async () => {
    const token = await shop();
    s.claude.answers = [{ status: 400, error: "Your credit balance is too low" }];
    expect((await s.write(token, ask())).status).toBe(502);
    expect(await uses()).toMatchObject([{ status: "failed", cost: 0, problem: "Claude answered 400: Your credit balance is too low" }]);
    s.claude.answers = [{ json: {}, stop: "refusal" }];
    expect((await s.write(token, ask())).body.error).toMatch(/can’t write that one/);
    expect((await s.overview(boss.token)).attention.unwritten).toBe(2);
    s.claude.answers = [{ json: null, stop: "schema_enforcement_failed" }, changed()];
    expect((await s.write(token, ask())).status).toBe(200);
  });

  it("counts each model that took part", async () => {
    const token = await shop();
    const iterations = [
      { type: "message", model: "claude-opus-5-6", input_tokens: 1000, output_tokens: 0 },
      { type: "fallback_message", model: "claude-opus-4-8", input_tokens: 1000, output_tokens: 100 },
    ];
    s.claude.answers = [{ ...changed(), usage: { iterations } }];
    await s.write(token, ask());
    expect((await uses())[0]!.cost).toBe(4000 + 5000 + 2500);
  });
});

describe("the next post", () => {
  it("replaces ready-made words once the business is known, then stops", async () => {
    const token = await shop();
    s.claude.answers = [{ json: { ...POST, picture: 2 } }];
    expect((await s.write(token, { type: "next" })).body.ws.posts[0].by).toBe("ready");
    await s.act(token, { type: "business.about", about: "We make chairs to order in Lagos", website: "" });
    for (let i = 0; i < 5; i++) await s.write(token, { type: "next" });
    const ws = await s.open(token);
    expect(ws.posts.map((p) => [p.by, p.change])).toEqual(Array(3).fill(["staff", null]));
    expect(s.claude.asked).toHaveLength(3);
    // One skipped: one more to take its place, planned after the rest. Never more than can still be approved.
    await s.act(token, { type: "post.skip", id: "p1" });
    const more = (await s.write(token, { type: "next" })).body.ws;
    expect(more.posts).toHaveLength(4);
    expect(more.posts[3].goesOut > more.posts[2].goesOut).toBe(true);
    for (const p of more.posts.slice(1)) await s.act(token, { type: "post.approve", id: p.id, version: p.version });
    await s.write(token, { type: "next" });
    expect(s.claude.asked).toHaveLength(4);
  });
  it("waits while the staff are paused", async () => {
    const token = await shop();
    await s.act(token, { type: "facts.add", facts: ["We open at 9"] });
    await s.act(token, { type: "staff.pause", paused: true });
    await s.write(token, { type: "next" });
    expect(s.claude.asked).toHaveLength(0);
  });
});

describe("chat", () => {
  it("answers, makes a post when asked, and offers what to say next", async () => {
    const token = await shop();
    s.claude.answers = [{ json: { reply: "You have 3 posts waiting.", post: null, picks: ["Make a new post", "x".repeat(90)] } }];
    let ws = (await s.write(token, { type: "chat", text: "What’s ready?" })).body.ws;
    expect(ws.chat).toMatchObject([{ from: "you", text: "What’s ready?" }, { from: "staff", text: "You have 3 posts waiting.", post: null, picks: ["Make a new post"] }]);
    s.claude.answers = [{ json: { reply: "Done.", post: { ...POST, caption: "10% off all sofas until Sunday.", picture: 1 }, picks: [] } }];
    ws = (await s.write(token, { type: "chat", text: "Post about our sale, 10% off all sofas until Sunday" })).body.ws;
    expect(ws.posts.at(-1)).toMatchObject({ id: "p4", status: "review", caption: "10% off all sofas until Sunday.\n\n#BolaChairs" });
    expect(ws.chat.at(-1).post).toBe("p4");
    expect((await s.open(token)).chat.at(-1)!.post).toBe("p4");
    expect(await uses()).toMatchObject([{ posts: 0 }, { posts: 1 }]);
    // The admin sees that it happened, never what was said.
    const row = (await s.call("GET", "/admin/businesses?search=Bola", { token: boss.token })).body.items[0];
    const seen = await s.call("GET", `/admin/businesses/${row.id}`, { token: boss.token });
    expect(JSON.stringify(seen.body)).not.toMatch(/sofas|Sunday/);
  });
  it("never trusts a price the staff said themselves, unless the owner says yes to it", async () => {
    const token = await shop();
    const offer = { json: { reply: "Done.", post: { ...POST, caption: "Everything 20% off.", picture: 1 }, picks: [] } };
    s.claude.answers = [{ json: { reply: "Should I offer 20% off?", post: null, picks: [] } }, { json: { reply: "Sure.", post: null, picks: [] } }, offer];
    await s.write(token, { type: "chat", text: "Any ideas?" });
    await s.write(token, { type: "chat", text: "No thanks" });
    expect((await s.write(token, { type: "chat", text: "Make a post" })).status).toBe(502);
    s.claude.answers = [{ json: { reply: "Should I offer 20% off?", post: null, picks: [] } }, offer];
    await s.write(token, { type: "chat", text: "Any ideas?" });
    expect((await s.write(token, { type: "chat", text: "Yes" })).body.ws.posts.at(-1).caption).toBe("Everything 20% off.\n\n#BolaChairs");
  });
  it("refuses an empty or endless message without asking", async () => {
    const token = await shop();
    for (const text of ["  ", "x".repeat(501)]) expect((await s.write(token, { type: "chat", text })).status).toBe(400);
    expect(s.claude.asked).toHaveLength(0);
  });
});

describe("a website", () => {
  it("is read by Claude, not by us, and only suggests", async () => {
    const token = await shop();
    await s.act(token, { type: "facts.add", facts: ["We are in Yaba"] });
    s.claude.answers = [{ json: { facts: ["we are in yaba", "Chairs from ₦85,000", "x".repeat(300), "Chairs from ₦85,000"] } }];
    const r = await s.write(token, { type: "site", website: "www.bola.example.com" });
    expect(r.body.facts).toEqual(["Chairs from ₦85,000", "x".repeat(160)]);
    expect(r.body.ws.knows.facts).toHaveLength(1);
    expect(r.body.ws.business.website).toBe("https://www.bola.example.com");
    expect(s.claude.asked[0].tools).toEqual([expect.objectContaining({ type: "web_fetch_20260318", allowed_domains: ["bola.example.com"], max_uses: 2 })]);
    for (const website of ["", "javascript:alert(1)", "nonsense"]) expect((await s.write(token, { type: "site", website })).status, website).toBe(400);
  });
});

describe("photos", () => {
  const add = (token: string, photo = JPEG, key: string = randomUUID()) => s.call("POST", "/photos", { token, body: { photo }, headers: { "idempotency-key": key } });
  it("are private, looked at once, and picked for posts", async () => {
    const token = await shop();
    s.claude.answers = [{ json: { about: "A green armchair" } }];
    const key = randomUUID();
    const [first] = await Promise.all([add(token, JPEG, key), add(token, JPEG, key)]);
    expect(first!.status).toBe(200);
    await expect.poll(async () => (await s.open(token)).photos.map((p) => p.about)).toEqual(["A green armchair"]);
    expect(s.claude.asked).toHaveLength(1);
    const photo = (await s.open(token)).photos[0]!;
    const path = photo.src.replace("/me", "");
    expect((await fetchPhoto(token, path)).status).toBe(200);
    const other = await shop("Other Shop");
    expect((await fetchPhoto(other, path)).status).toBe(404);
    expect((await s.call("POST", `${path}/remove`, { token: other, headers: { "idempotency-key": randomUUID() } })).status).toBe(404);

    s.claude.answers = [changed({ picture: 1 })];
    const post = (await s.write(token, ask())).body.ws.posts[0];
    expect(post).toMatchObject({ image: photo.src, imageAlt: "A green armchair" });
    // Taken off the list, but a post still shows it.
    const gone = await s.call("POST", `${path}/remove`, { token, headers: { "idempotency-key": randomUUID() } });
    expect(gone.body.ws.photos).toEqual([]);
    expect((await fetchPhoto(token, path)).status).toBe(200);
  });
  it("must be real, small photos, and never a stranger’s in the sample", async () => {
    const token = await shop();
    expect((await add(token, Buffer.from("<svg>").toString("base64"))).status).toBe(400);
    expect((await add(token, Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(300_001)]).toString("base64"))).status).toBe(400);
    const sample = (await s.call("POST", "/auth/sample")).body.token;
    expect((await add(sample)).status).toBe(422);
  });
  const fetchPhoto = (token: string, path: string) => fetch(`${s.base}${path}`, { headers: { "x-web-key": "k".repeat(40), authorization: `Bearer ${token}` } });
});

describe("who can ask", () => {
  it("answers samples with ready-made words and never pays for them", async () => {
    const token = (await s.call("POST", "/auth/sample")).body.token;
    const r = await s.write(token, ask("d1", { how: "offer" }));
    expect(r.body.ws.posts[0].caption).toContain("₦450,000");
    const chat = (await s.write(token, { type: "chat", text: "Make one about delivery" })).body.ws;
    expect(chat.posts.at(-1).topic).toBe("Free delivery in Lagos");
    expect(chat.chat.at(-1).post).toBe(chat.posts.at(-1).id);
    expect((await s.write(token, { type: "site", website: "a.com" })).status).toBe(422);
    expect(s.claude.asked).toHaveLength(0);
    expect(await uses()).toEqual([]);
  });
  it("asks for a confirmed email first, and refuses strangers, admins and stopped accounts", async () => {
    const { token } = await s.signUp("Unconfirmed", undefined, false);
    expect(await s.write(token, ask())).toMatchObject({ status: 403, body: { field: "email" } });
    expect((await s.call("POST", "/write", { body: ask() })).status).toBe(401);
    expect((await s.write(boss.token, ask())).status).toBe(403);
    const stopped = await shop("Stopped");
    await s.db.pool.query("update businesses set stopped_at = now() where name = 'Stopped'");
    expect((await s.write(stopped, ask())).status).toBe(422);
    expect(s.claude.asked).toHaveLength(0);
  });
});

describe("the admin", () => {
  it("sees the month’s writing and changes how it works, noting who did", async () => {
    const token = await shop("Seen Shop");
    s.claude.answers = [changed()];
    await s.write(token, ask());
    const get = async (q = "") => (await s.call("GET", `/admin/writing${q}`, { token: boss.token })).body;
    const report = await get("?search=seen");
    expect(report).toMatchObject({ settings: { on: true, quality: "best", monthly: 20, asksADay: 20 }, state: "on", spent: 14_000, changes: 1, businesses: 1, failed: 0, list: { total: 1, items: [{ name: "Seen Shop", changes: 1, asks: 1, spent: 14_000 }] } });
    expect((await get("?search=nobody")).list.total).toBe(0);
    const save = (more = {}) => s.call("POST", "/admin/writing", { token: boss.token, body: { on: true, quality: "lowest", monthly: "$12.50", asksADay: "5", ...more } });
    expect((await save()).status).toBe(200);
    expect((await get()).settings).toEqual({ on: true, quality: "lowest", monthly: 12.5, asksADay: 5 });
    s.claude.asked = [];
    await s.write(token, ask("p2"));
    expect(s.claude.asked[0].model).toBe("claude-haiku-5-5");
    expect(s.claude.asked[0]).not.toHaveProperty("fallbacks");
    for (const bad of [{ monthly: "0" }, { monthly: "lots" }, { asksADay: 0 }, { quality: "free" }]) expect((await save(bad)).status).toBe(400);
    await save({ on: false });
    expect((await s.open(token)).writing).toBe(false);
    expect((await s.write(token, ask("p3"))).status).toBe(409);
    const notes = (await s.call("GET", "/admin/history", { token: boss.token })).body.items.map((n: { text: string }) => n.text);
    expect(notes).toEqual(expect.arrayContaining(["Switched writing off", "Changed the most to spend a month from $20 to $12.50", "Changed writing quality from Best to Lowest cost", "Changed asks a day from 20 to 5"]));
  });
});
