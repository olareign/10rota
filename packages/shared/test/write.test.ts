import { describe, expect, it } from "vitest";
import { REVIEW_MAX, act, addPost, banned, demoWorkspace, madeUp, newWorkspace, nextToWrite, rewrite, sampleChange, sampleChat, websiteSchema, workspaceSchema, writeSchema, type Action, type Words, type Workspace } from "../src";

const now = new Date("2026-12-26T10:00:00Z");
const fresh = (): Workspace => ({ ...newWorkspace({ name: "Ada Homes", kind: "furniture", goal: "sell" }, now), writing: true });
const run = (ws: Workspace, a: Action) => {
  const r = act(ws, a, now);
  if (!r.ok) throw new Error(r.error);
  return r.ws;
};
const words: Words = { topic: "New", caption: "New words", image: "/a.jpg", imageAlt: "A", why: "Because", by: "staff", left: null };

describe("nothing is made up", () => {
  const known = "Sofas start from ₦450,000. Delivery is free within Lagos. Call 0803 123 4567. Shop at adahomes.com";
  it("lets through what the owner said, however it is written", () => {
    for (const ok of ["Sofas from ₦450k", "From N450,000", "450,000 naira", "Free delivery in Lagos", "We deliver free", "Call +234 803 123 4567", "See www.adahomes.com/sofas", "Made in 3 weeks", "No prices here"]) expect(madeUp(ok, known), ok).toEqual([]);
  });
  it("catches every kind of claim they didn’t make", () => {
    for (const no of ["Only ₦45,000", "Now NGN 400,000", "20% off", "5 percent back", "Call 0805 555 1234", "Visit cheapsofas.ng", "Money-back guarantee", "Big discounts today", "Buy one get one", "₦4.5m"]) expect(madeUp(no, known), no).not.toEqual([]);
    expect(madeUp("Free delivery everywhere", "We deliver in Lagos")).toEqual(["Free delivery"]);
  });
  it("finds the words an owner never wants, as whole words", () => {
    expect(banned("The CHEAP one, best in Nigeria!", "cheap, best in Nigeria,")).toEqual(["cheap", "best in Nigeria"]);
    expect(banned("Cheaper is not cheapest", "cheap")).toEqual([]);
    expect(banned("c++ (really)", "c++, (really)")).toEqual(["c++", "(really)"]);
  });
});

describe("what the staff know", () => {
  it("keeps facts once, up to 30, and never reuses a number", () => {
    let ws = run(fresh(), { type: "facts.add", facts: ["We open at 9", " we open at 9 ", "Closed on Sundays"] });
    expect(ws.knows.facts).toEqual([{ id: "f1", text: "We open at 9" }, { id: "f2", text: "Closed on Sundays" }]);
    expect(act(ws, { type: "facts.add", facts: ["WE OPEN AT 9"] }, now).ok).toBe(false);
    ws = run(ws, { type: "facts.remove", id: "f1" });
    expect(run(ws, { type: "facts.add", facts: ["New one"] }).knows.facts.at(-1)!.id).toBe("f3");
    ws = run(ws, { type: "facts.add", facts: Array.from({ length: 29 }, (_, i) => `Fact number ${i}`) });
    expect(act(ws, { type: "facts.add", facts: ["One too many"] }, now).ok).toBe(false);
    for (const bad of ["", "ab", "x".repeat(161)]) expect(act(fresh(), { type: "facts.add", facts: [bad] }, now).ok).toBe(false);
  });
  it("checks how it sounds and the website", () => {
    expect(run(fresh(), { type: "voice", tone: "playful", never: "cheap" }).knows).toMatchObject({ tone: "playful", never: "cheap" });
    expect(act(fresh(), { type: "voice", tone: "angry", never: "" }, now).ok).toBe(false);
    expect(run(fresh(), { type: "website", website: "adahomes.com" }).business.website).toBe("https://adahomes.com");
    expect(act(fresh(), { type: "website", website: "javascript:alert(1)" }, now).ok).toBe(false);
    expect(websiteSchema.parse("")).toBe("");
  });
  it("reads records saved before any of this existed", () => {
    const { knows: _k, photos: _p, writing: _w, ...old } = newWorkspace({ name: "Old", kind: "food" }, now);
    const posts = old.posts.map(({ by: _b, left: _l, change: _c, ...p }) => p);
    expect(workspaceSchema.parse({ ...old, posts, chat: [{ id: "c0", from: "you", text: "Hi" }] })).toMatchObject({ writing: false, photos: [], knows: { tone: "friendly", facts: [] }, posts: [{ by: "ready", change: null }, {}, {}], chat: [{ post: null, picks: [] }] });
  });
});

describe("what is written next", () => {
  const knowing = () => run(fresh(), { type: "facts.add", facts: ["We open at 9"] });
  it("replaces ready-made posts once something is known, earliest first", () => {
    expect(nextToWrite(fresh())).toBeNull();
    expect(nextToWrite(knowing())).toBe("p1");
    expect(nextToWrite(run(knowing(), { type: "post.edit", id: "p1", caption: "Mine" }))).toBe("p2");
  });
  it("adds one when fewer than three wait, and never more than can be approved", () => {
    expect(nextToWrite(run(fresh(), { type: "post.skip", id: "p1" }))).toBe("new");
    const used = { ...fresh(), freePosts: 1 };
    expect(nextToWrite(run(used, { type: "post.approve", id: "p1", version: 1 }))).toBeNull();
  });
  it("stops when it shouldn’t write", () => {
    const ws = knowing();
    for (const no of [{ ...ws, writing: false }, { ...ws, demo: true }, { ...ws, stopped: true }, { ...ws, social: { ...ws.social, paused: true } }]) expect(nextToWrite(no)).toBeNull();
    // Nothing is known at all until they introduce the business or add a fact.
    const stranger = run({ ...fresh(), business: { ...fresh().business, goal: null } }, { type: "post.skip", id: "p1" });
    expect(nextToWrite(stranger)).toBeNull();
    expect(nextToWrite(run(stranger, { type: "facts.add", facts: ["We open at 9"] }))).toBe("p2");
  });
});

describe("when posts go out", () => {
  it("gives each its own day, before and after 5 PM", () => {
    for (const at of ["2026-12-26T10:00:00Z", "2026-12-26T16:00:00Z", "2026-12-26T20:00:00Z"]) {
      const days = newWorkspace({ name: "A shop", kind: "food" }, new Date(at)).posts.map((p) => p.goesOut);
      expect(new Set(days).size, at).toBe(3);
      expect(days[0]! > new Date(at).toISOString()).toBe(true);
    }
  });
});

describe("putting words into a post", () => {
  it("keeps the old ones until the owner edits or approves", () => {
    const old = fresh().posts[0]!;
    const r = rewrite(fresh(), "p1", 1, words, "Shorter now.", now);
    if (!r.ok) throw new Error(r.error);
    expect(r.ws.posts[0]).toMatchObject({ caption: "New words", version: 2, change: { note: "Shorter now.", from: { caption: old.caption, by: "ready" } } });
    expect(run(r.ws, { type: "post.back", id: "p1" }).posts[0]).toMatchObject({ caption: old.caption, image: old.image, version: 3, change: null });
    expect(run(r.ws, { type: "post.approve", id: "p1", version: 2 }).posts[0]!.change).toBeNull();
    expect(run(r.ws, { type: "post.edit", id: "p1", caption: "Mine" }).posts[0]!.change).toBeNull();
  });
  it("leaves a post that moved on", () => {
    expect(rewrite(fresh(), "p1", 2, words, "", now).ok).toBe(false);
    expect(rewrite(run(fresh(), { type: "post.approve", id: "p1", version: 1 }), "p1", 1, words, "", now).ok).toBe(false);
  });
  it("plans a new post for the day after the last one, up to a limit", () => {
    let ws = fresh();
    const last = ws.posts.at(-1)!.goesOut;
    const one = addPost(ws, words, now)!;
    expect(one.id).toBe("p4");
    expect(Date.parse(one.ws.posts.at(-1)!.goesOut) - Date.parse(last)).toBe(86_400_000);
    while (ws.posts.length < REVIEW_MAX) ws = addPost(ws, words, now)!.ws;
    expect(addPost(ws, words, now)).toBeNull();
  });
});

describe("the sample shop", () => {
  it("only says what its own facts say", () => {
    const ws = demoWorkspace(now);
    const known = [ws.business.about, ...ws.knows.facts.map((f) => f.text), ...ws.chat.map((m) => m.text)].join("\n");
    for (const p of ws.posts) expect(madeUp(p.caption, known), p.id).toEqual([]);
    for (const how of ["shorter", "warmer", "fun", "offer", "idea", null] as const) {
      const r = sampleChange(ws, "d1", 1, how, now);
      if (!r.ok) throw new Error(r.error);
      expect(madeUp(r.ws.posts[0]!.caption, known), String(how)).toEqual([]);
      expect(banned(r.ws.posts[0]!.caption, ws.knows.never)).toEqual([]);
    }
  });
  it("makes a post when asked and answers when not", () => {
    const made = sampleChat(demoWorkspace(now), "Make a new post", now);
    expect(made.posts.find((p) => p.id === made.chat.at(-1)!.post)?.status).toBe("review");
    for (const q of ["Will you post without me?", "What’s ready for me?", "Do I have any leads?"]) expect(sampleChat(demoWorkspace(now), q, now).chat.at(-1)!.post, q).toBeNull();
  });
});

describe("what can be asked", () => {
  it("needs a choice or some words", () => {
    const base = { type: "change", id: "p1", version: 1 };
    expect(writeSchema.safeParse({ ...base, how: null, text: "  " }).success).toBe(false);
    expect(writeSchema.safeParse({ ...base, how: "shorter", text: "" }).success).toBe(true);
    expect(writeSchema.safeParse({ type: "site", website: "" }).success).toBe(false);
  });
});
