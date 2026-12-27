import { describe, expect, it } from "vitest";
import { CAPTION_MAX, act, endTags, newWorkspace, nextToWrite, readTags, retag, savedTags, tagsSchema, withOurs, withTags, workspaceSchema, type Action, type Workspace } from "../src";

const now = new Date("2026-12-26T10:00:00Z");
const fresh = (name = "Ada Homes"): Workspace => ({ ...newWorkspace({ name, kind: "furniture", goal: "sell" }, now), writing: true });
const run = (ws: Workspace, a: Action) => {
  const r = act(ws, a, now);
  if (!r.ok) throw new Error(r.error);
  return r.ws;
};
const wrong = (tags: string) => tagsSchema.safeParse({ tags }).error?.issues[0]?.message;

describe("what an owner types", () => {
  it("is read with or without #, commas and spaces, each tag once", () => {
    expect(readTags(" #AdaHomes, lagos#Sofas  LAGOS ")).toEqual(["AdaHomes", "lagos", "Sofas"]);
    expect(readTags("Ìbàdàn 日本 home_style")).toEqual(["Ìbàdàn", "日本", "home_style"]);
    expect(readTags("")).toEqual([]);
  });
  it("is refused in words that say how to fix it", () => {
    expect(wrong("home-style")).toBe("“home-style” won’t work. Use letters and numbers only");
    expect(wrong("#2026")).toContain("letters");
    expect(wrong("a".repeat(31))).toContain("30");
    expect(wrong("a b c d e f")).toContain("Keep it to 5");
    expect(wrong("a b c d e A")).toBeUndefined();
    expect(wrong("")).toBeUndefined();
  });
});

describe("putting them on a post", () => {
  it("puts ours first, keeps what was written for it, and stops at five", () => {
    expect(withOurs("Hello.\n\nAda Homes\n#Cosy #lagos #Warm #Soft", ["AdaHomes", "Lagos"])).toBe("Hello.\n\nAda Homes\n#AdaHomes #Lagos #Cosy #Warm #Soft");
    expect(withOurs("Hello.\n\nAda Homes", ["AdaHomes"], "Ada Homes")).toBe("Hello.\n\nAda Homes\n#AdaHomes");
    expect(withOurs("Hello.", ["AdaHomes"])).toBe("Hello.\n\n#AdaHomes");
    expect(withOurs(withOurs("Hello.", ["A"]), ["A"])).toBe("Hello.\n\n#A");
  });
  it("counts tags inside the words, and never repeats one", () => {
    expect(withTags("Our #Sofas and #Lagos days.", ["lagos", "a", "b", "c", "d"])).toBe("Our #Sofas and #Lagos days.\n\n#a #b #c");
    expect(withTags("We’re #1 in town", ["a"])).toBe("We’re #1 in town\n\n#a");
  });
  it("never makes a post too long, and can take them all off", () => {
    const long = "x".repeat(CAPTION_MAX - 5);
    expect(withTags(long, ["ab", "cd"])).toBe(`${long}\n\n#ab`);
    expect(withTags("Hi.\n#a #b", [])).toBe("Hi.");
    expect(endTags("Hi #there.\n#a #b\n")).toEqual(["a", "b"]);
  });
  it("swaps old for new and leaves the rest", () => expect(retag("Hi.\n#Old #Cosy", ["old"], ["New"])).toBe("Hi.\n#New #Cosy"));
});

describe("the saved ones", () => {
  it("start as the business name, on every first post", () => {
    expect(savedTags(fresh("ada homes & co"))).toEqual(["AdaHomesCo"]);
    expect(savedTags(fresh("24/7"))).toEqual([]);
    for (const p of fresh().posts) expect(endTags(p.caption)[0]).toBe("AdaHomes");
    expect(run(fresh(), { type: "business.intro", name: "Bola Foods", kind: "food", goal: "sell" }).posts[0]!.caption).toContain("\nBola Foods\n#BolaFoods ");
  });
  it("reach posts waiting to be checked, and never one already approved", () => {
    const one = run(fresh(), { type: "post.approve", id: "p1", version: 1 });
    const ws = run(one, { type: "tags", tags: "sofas lagos" });
    expect(ws.posts[0]).toBe(one.posts[0]);
    expect(ws.posts[1]).toMatchObject({ version: 2, status: "review" });
    expect(endTags(ws.posts[1]!.caption).slice(0, 2)).toEqual(["sofas", "lagos"]);
    expect(ws.posts[1]!.caption).not.toContain("#AdaHomes");
    // What the owner saw is not what is there now, so an old screen can't approve it.
    expect(act(ws, { type: "post.approve", id: "p2", version: 1 }, now).ok).toBe(false);
  });
  it("can all be removed", () => {
    const ws = run(fresh(), { type: "tags", tags: "" });
    expect(savedTags(ws)).toEqual([]);
    expect(ws.posts[0]!.caption).not.toContain("AdaHomes");
  });
  it("don’t count as work on a post, so it is still written for the business", () => {
    const ws = run(fresh(), { type: "tags", tags: "sofas" });
    expect(nextToWrite(run(ws, { type: "facts.add", facts: ["We open at 9"] }))).toBe("p1");
    expect(run(ws, { type: "business.intro", name: "Ada", kind: "food", goal: "sell" }).posts[0]!.topic).toBe("Fresh on the table");
  });
  it("are empty in records from before, without a problem", () => {
    const { tags: _t, ...knows } = fresh().knows;
    expect(workspaceSchema.parse({ ...fresh(), knows }).knows.tags).toBeNull();
  });
});
