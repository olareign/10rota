import { describe, expect, it } from "vitest";
import {
  KINDS,
  act,
  answer,
  canMovePost,
  demoWorkspace,
  freePostsLeft,
  newWorkspace,
  nextIdea,
  nextToReview,
  setupLeft,
  showClock, showDateTime, showDays,
  showTimeLeft,
  showWhen,
  signUpSchema,
  workspaceSchema,
  POST_STATUSES,
  type Action,
  type Workspace,
} from "../src";

const now = new Date("2026-12-26T10:00:00Z");
const fresh = () => newWorkspace({ name: "Ada Homes", kind: "furniture" }, now);
const run = (ws: Workspace, ...actions: Action[]) =>
  actions.reduce((w, a) => {
    const r = act(w, a, now);
    if (!r.ok) throw new Error(r.error);
    return r.ws;
  }, ws);
const post = (ws: Workspace, id = "p1") => ws.posts.find((p) => p.id === id)!;

describe("approving a post", () => {
  it("covers the exact version the owner saw", () => {
    const ws = run(fresh(), { type: "post.edit", id: "p1", caption: "New words" });
    expect(act(ws, { type: "post.approve", id: "p1", version: 1 }, now)).toEqual({
      ok: false,
      error: "This post has changed. Read it again before you approve it.",
    });
    expect(post(run(ws, { type: "post.approve", id: "p1", version: 2 })).status).toBe("approved");
  });
  it("does nothing on a second tap", () => {
    const once = run(fresh(), { type: "post.approve", id: "p1", version: 1 });
    expect(run(once, { type: "post.approve", id: "p1", version: 1 })).toBe(once);
  });
  it("needs approval again after an edit", () => {
    const ws = run(fresh(), { type: "post.approve", id: "p1", version: 1 }, { type: "post.edit", id: "p1", caption: "Other words" });
    expect(post(ws)).toMatchObject({ status: "review", approvedVersion: null, version: 2 });
  });
  it("keeps the approval when nothing changed", () => {
    const ws = run(fresh(), { type: "post.approve", id: "p1", version: 1 });
    expect(run(ws, { type: "post.edit", id: "p1", caption: post(ws).caption })).toBe(ws);
  });
  it("can be taken back until it goes out", () => {
    const ws = run(fresh(), { type: "post.approve", id: "p1", version: 1 }, { type: "post.recall", id: "p1" });
    expect(post(ws).status).toBe("review");
    const out = run(ws, { type: "post.approve", id: "p1", version: 1 }, { type: "post.posted", id: "p1" });
    expect(act(out, { type: "post.recall", id: "p1" }, now).ok).toBe(false);
  });
  it("stops at the free posts", () => {
    let ws = fresh();
    ws = { ...ws, posts: [...ws.posts, { ...post(ws), id: "p4" }] };
    ws = run(ws, ...["p1", "p2", "p3"].map((id) => ({ type: "post.approve", id, version: 1 }) as const));
    expect(freePostsLeft(ws)).toBe(0);
    expect(act(ws, { type: "post.approve", id: "p4", version: 1 }, now).ok).toBe(false);
  });
});

describe("changing a post", () => {
  it("refuses empty and over-long words", () => {
    for (const caption of ["", "   ", "x".repeat(2201)])
      expect(act(fresh(), { type: "post.edit", id: "p1", caption }, now).ok).toBe(false);
  });
  it("refuses a post that isn't there", () => {
    expect(act(fresh(), { type: "post.skip", id: "nope" }, now).ok).toBe(false);
  });
  it("never moves a finished post", () => {
    for (const to of POST_STATUSES) for (const from of ["published", "skipped"] as const) expect(canMovePost(from, to)).toBe(false);
    expect(act(demoWorkspace(now), { type: "post.edit", id: "d5", caption: "Late change" }, now).ok).toBe(false);
  });
  it("gives a different idea each time, for every kind of business", () => {
    for (const kind of KINDS) {
      const ws = newWorkspace({ name: "Shop", kind }, now);
      const next = run(ws, { type: "post.another", id: "p1" });
      expect(post(next).topic).not.toBe(post(ws).topic);
      expect(post(next).version).toBe(2);
      expect(nextIdea(ws.business).caption).toContain("Shop");
    }
  });
});

describe("leads, staff and setup", () => {
  it("moves a lead only where it can go", () => {
    const ws = demoWorkspace(now);
    expect(act(ws, { type: "lead.move", id: "l4", to: "lost" }, now).ok).toBe(false);
    expect(run(ws, { type: "lead.move", id: "l1", to: "contacted" }).leads[0]!.status).toBe("contacted");
  });
  it("sends a reply only while the platform still allows it", () => {
    const ws = demoWorkspace(now);
    const sent = run(ws, { type: "lead.reply", id: "l1", text: " Yes, we deliver. " }).leads[0]!;
    expect(sent.status).toBe("contacted");
    expect(sent.talk.at(-1)).toMatchObject({ from: "you", text: "Yes, we deliver." });
    expect(act(ws, { type: "lead.reply", id: "l3", text: "Hello" }, now).ok).toBe(false);
    expect(act(ws, { type: "lead.reply", id: "l1", text: "  " }, now).ok).toBe(false);
    const closed = run(ws, { type: "lead.move", id: "l1", to: "lost" });
    expect(act(closed, { type: "lead.reply", id: "l1", text: "Hello" }, now).ok).toBe(false);
  });
  it("refuses hours that end before they start, and no days", () => {
    expect(act(fresh(), { type: "staff.hours", hours: { days: [1], start: "17:00", end: "09:00" } }, now).ok).toBe(false);
    expect(act(fresh(), { type: "staff.hours", hours: { days: [], start: "09:00", end: "17:00" } }, now).ok).toBe(false);
  });
  it("works out what setup is left from the records", () => {
    expect(setupLeft(fresh()).filter((s) => s.done)).toHaveLength(0);
    expect(setupLeft(demoWorkspace(now)).every((s) => s.done)).toBe(true);
  });
  it("answers from the business's own records", () => {
    expect(answer(fresh(), "Will you post without me?", now)).toContain("until you approve");
    expect(answer(demoWorkspace(now), "Do I have any leads?", now)).toContain("2 new leads");
    expect(answer(fresh(), "What is the capital of France?", now)).toContain("can’t answer that yet");
    expect(act(fresh(), { type: "ask", text: "  " }, now).ok).toBe(false);
  });
});

describe("introducing a business", () => {
  const intro = { type: "business.intro", name: "Dosinex", kind: "software", goal: "signups" } as const;
  it("makes the first posts again to fit, and ends them with what the owner wants", () => {
    const ws = run(newWorkspace({ name: "New" }, now), intro);
    expect(ws.business).toMatchObject({ name: "Dosinex", kind: "software", goal: "signups" });
    expect(ws.posts[0]!.topic).toBe("The job nobody enjoys");
    expect(ws.posts[0]!.caption).toMatch(/get you started\.\n\nDosinex\n#/);
    expect(ws.posts.every((p) => !/sell|buy/i.test(p.caption))).toBe(true);
  });
  it("never touches a post the owner has worked on", () => {
    const mine = run(fresh(), { type: "post.approve", id: "p1", version: 1 });
    expect(run(mine, intro).posts).toBe(mine.posts);
  });
  it("asks for a real sentence and a real website", () => {
    const say = (about: string, website = "") => act(fresh(), { type: "business.about", about, website }, now);
    expect(say("Hi").ok).toBe(false);
    for (const bad of ["not a site", "javascript:alert(1)", "https://"]) expect(say("We help teams hire faster", bad).ok, bad).toBe(false);
    const good = say("We help teams hire faster", "dosinex.com");
    expect(good.ok && good.ws.business.website).toBe("https://dosinex.com");
  });
  it("lets the owner choose a face and a name for their staff", () => {
    expect(run(fresh(), { type: "staff.look", look: "man-1", name: " Kola " }).social).toMatchObject({ look: "man-1", name: "Kola" });
    expect(act(fresh(), { type: "staff.look", look: "man-1", name: " " }, now).ok).toBe(false);
  });
});

describe("records and dates", () => {
  it("builds workspaces that match the schema", () => {
    for (const kind of KINDS) expect(workspaceSchema.safeParse(newWorkspace({ name: "Shop", kind }, now)).success).toBe(true);
    const demo = demoWorkspace(now);
    expect(workspaceSchema.safeParse(demo).success).toBe(true);
    expect(nextToReview(demo)!.id).toBe("d1");
  });
  it("shows dates in the business's time zone", () => {
    expect(showDateTime("2026-10-27T08:12:00Z")).toBe("27 Oct 2026, 9:12 AM WAT");
    expect(showWhen("2026-12-26T23:30:00Z", now)).toBe("Tomorrow, 12:30 AM");
    expect(showWhen("2026-12-27T16:00:00Z", now)).toBe("Tomorrow, 5 PM");
    expect(showWhen("2026-12-29T16:00:00Z", now)).toBe("Tuesday, 5 PM");
    expect(showWhen("2026-12-22T16:00:00Z", now)).toBe("Tue 22 Dec, 5 PM");
    expect(showWhen("2027-01-04T16:00:00Z", now)).toBe("4 Jan 2027, 5 PM");
    expect([[1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6], [1, 3, 5], [0, 6], [2], [0, 5, 6]].map(showDays)).toEqual(["Mon to Fri", "Every day", "Mon, Wed and Fri", "Sat and Sun", "Tue", "Fri to Sun"]);
    expect([showClock("09:00"), showClock("00:30"), showClock("17:00")]).toEqual(["9 AM", "12:30 AM", "5 PM"]);
    expect(showTimeLeft("2026-12-26T09:00:00Z", now)).toBe("Time to reply has ended");
  });
  it("checks a sign-up", () => {
    const good = { person: "Ada Obi", name: "Ada Homes", email: " ada@example.com ", password: "long enough pw", agree: true };
    expect(signUpSchema.parse(good).email).toBe("ada@example.com");
    for (const bad of [{ name: "A" }, { person: "" }, { email: "ada@" }, { password: "short" }, { agree: false }])
      expect(signUpSchema.safeParse({ ...good, ...bad }).success).toBe(false);
  });
});
