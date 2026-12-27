import { describe, expect, it } from "vitest";
import { SEND_WHYS, accountOff, accountOn, act, demoWorkspace, land, newWorkspace, sendTime, sendsOf, whyWords, workspaceSchema, PLATFORMS, type Action, type Platform, type Workspace } from "../src";

const now = new Date("2026-12-28T09:00:00.000Z");
const later = new Date("2026-12-28T16:01:00.000Z");
const shop = (...on: Platform[]) => on.reduce((ws, p) => accountOn(ws, p, `@${p}`, now), newWorkspace({ name: "Ada Homes", kind: "furniture", goal: "sell" }, now, 20));
const run = (ws: Workspace, a: Action, at = now) => {
  const r = act(ws, a, at);
  if (!r.ok) throw new Error(r.error);
  return r.ws;
};
const refused = (ws: Workspace, a: Action, at = now) => {
  const r = act(ws, a, at);
  return r.ok ? "" : r.error;
};
const post = (ws: Workspace, id = "p1") => ws.posts.find((p) => p.id === id)!;
const stand = (ws: Workspace) => Object.fromEntries(sendsOf(ws, "p1").map((s) => [s.platform, s.status]));
const APPROVE: Action = { type: "post.approve", id: "p1", version: 1 };
const sending = (ws: Workspace): Workspace => ({ ...ws, sends: ws.sends.map((s) => (s.status === "waiting" ? { ...s, status: "sending" } : s)) });

describe("choosing where a post goes", () => {
  it("goes to every connected account unless told otherwise", () => {
    expect(stand(run(shop("instagram", "tiktok"), APPROVE))).toEqual({ instagram: "waiting", tiktok: "waiting" });
    expect(stand(run(shop("instagram", "tiktok"), { ...APPROVE, to: ["tiktok"] }))).toEqual({ tiktok: "waiting" });
  });
  it("needs one place when something is connected, and none when nothing is", () => {
    expect(refused(shop("instagram"), { ...APPROVE, to: [] })).toContain("Choose where");
    const ws = run(shop(), APPROVE);
    expect(post(ws).status).toBe("approved");
    expect(ws.sends).toEqual([]);
  });
  it("says so when a chosen account has gone, and never drops it quietly", () => {
    const ws = shop("instagram", "tiktok");
    expect(refused({ ...ws, accounts: { ...ws.accounts, tiktok: "expired" } }, { ...APPROVE, to: ["instagram", "tiktok"] })).toContain("TikTok isn’t connected");
  });
  it("is one approval however often it is tapped, and can add a place later", () => {
    const once = run(shop("instagram", "facebook"), { ...APPROVE, to: ["instagram"] });
    expect(run(once, APPROVE)).toBe(once);
    const more = run(once, { ...APPROVE, to: ["instagram", "facebook"] });
    expect(stand(more)).toEqual({ instagram: "waiting", facebook: "waiting" });
    expect(post(more).status).toBe("approved");
  });
  it("uses the next 5 PM when the post’s own time has passed", () => {
    expect(sendTime(post(shop()), now)).toBe("2026-12-28T16:00:00.000Z");
    expect(sendTime(post(shop()), later)).toBe("2026-12-29T16:00:00.000Z");
    expect(sendsOf(run(shop("instagram"), APPROVE, later), "p1")[0]!.due).toBe("2026-12-29T16:00:00.000Z");
  });
});

describe("changing your mind", () => {
  const ready = () => run(shop("instagram", "facebook"), APPROVE);
  it("calls off what is waiting when the words change, are taken back or skipped", () => {
    for (const a of [{ type: "post.edit", id: "p1", caption: "New words" }, { type: "post.recall", id: "p1" }] as Action[]) {
      const ws = run(ready(), a);
      expect(sendsOf(ws, "p1"), a.type).toEqual([]);
      expect(post(ws).status, a.type).toBe("review");
    }
  });
  it("can’t change anything while it is going out", () => {
    const ws = sending(ready());
    for (const a of [{ type: "post.edit", id: "p1", caption: "New words" }, { type: "post.recall", id: "p1" }, { type: "post.posted", id: "p1" }] as Action[]) expect(refused(ws, a), a.type).toContain("going out right now");
  });
  it("never sends a post in review because an account came back", () => {
    let ws = land(sending(ready()), "p1-instagram", { status: "sent", link: null }, now);
    ws = land(ws, "p1-facebook", { status: "failed", why: "signed_out" }, now);
    ws = run(ws, { type: "post.edit", id: "p1", caption: "New words" });
    ws = accountOn(ws, "facebook", "Ada", now);
    expect(ws.sends.some((s) => s.status === "waiting")).toBe(false);
    expect(post(ws).status).toBe("review");
    // Approving again only goes where it hasn't been.
    ws = run(ws, { type: "post.approve", id: "p1", version: 2 });
    expect(stand(ws)).toEqual({ instagram: "sent", facebook: "waiting" });
  });
});

describe("what happened to it", () => {
  const going = () => sending(run(shop("instagram", "facebook", "tiktok"), APPROVE));
  it("follows its places: posted, one tap left, needs a look", () => {
    let ws = land(going(), "p1-instagram", { status: "sent", link: "https://x" }, now);
    expect(post(ws).status).toBe("approved");
    ws = land(ws, "p1-facebook", { status: "sent", link: null }, now);
    ws = land(ws, "p1-tiktok", { status: "inbox", link: null }, now);
    expect(post(ws).status).toBe("sent");
    ws = run(ws, { type: "post.posted", id: "p1", platform: "tiktok" });
    expect(post(ws).status).toBe("published");
    expect(sendsOf(ws, "p1").find((s) => s.platform === "tiktok")).toMatchObject({ status: "sent", mine: true });
    expect(post(ws).history.at(-1)!.text).toBe("You said it’s on TikTok");
  });
  it("tries again only what didn’t go, and only once the account is back", () => {
    let ws = land(going(), "p1-instagram", { status: "failed", why: "signed_out" }, now);
    ws = land(ws, "p1-facebook", { status: "sent", link: null }, now);
    ws = land(ws, "p1-tiktok", { status: "unsure", why: "unsure" }, now);
    expect(post(ws).status).toBe("failed");
    expect(refused({ ...ws, accounts: { ...ws.accounts, instagram: "expired" } }, { type: "post.retry", id: "p1", platform: "instagram" })).toBe("Connect Instagram first.");
    // Without naming it, one we aren't sure about is never sent again.
    expect(stand(run(ws, { type: "post.retry", id: "p1" }))).toEqual({ instagram: "waiting", facebook: "sent", tiktok: "unsure" });
    expect(stand(run(ws, { type: "post.retry", id: "p1", platform: "tiktok" }))).toMatchObject({ tiktok: "waiting" });
    expect(refused(ws, { type: "post.retry", id: "p1", platform: "facebook" })).toContain("doesn’t need");
  });
  it("sends what it missed when the same account is connected again, but not old posts or another account", () => {
    const missed = land(sending(run(shop("instagram"), APPROVE)), "p1-instagram", { status: "failed", why: "signed_out" }, now);
    expect(stand(accountOn(missed, "instagram", "@a", now))).toEqual({ instagram: "waiting" });
    expect(stand(accountOn(missed, "instagram", "@other", now, false))).toEqual({ instagram: "failed" });
    expect(stand(accountOn(missed, "instagram", "@a", new Date("2027-01-02T09:00:00Z")))).toEqual({ instagram: "failed" });
  });
  it("leaves the rest without undoing what is out", () => {
    let ws = land(going(), "p1-instagram", { status: "sent", link: null }, now);
    ws = land(ws, "p1-facebook", { status: "failed", why: "refused" }, now);
    ws = land(ws, "p1-tiktok", { status: "failed", why: "limit" }, now);
    ws = run(ws, { type: "post.skip", id: "p1" });
    expect(post(ws).status).toBe("published");
    expect(stand(ws)).toEqual({ instagram: "sent" });
  });
  it("calls off waiting posts when an account is disconnected, and keeps the ones that are out", () => {
    const ws = accountOff(run(shop("instagram", "facebook"), APPROVE), "instagram", now);
    expect(stand(ws)).toEqual({ facebook: "waiting" });
    expect(ws.accounts.instagram).toBe("off");
    expect(ws.names.instagram).toBeUndefined();
  });
});

describe("words and shapes", () => {
  it("has something helpful to say for every reason, on every platform", () => {
    for (const p of PLATFORMS)
      for (const why of SEND_WHYS) {
        const w = whyWords(why, p);
        expect(w.title.length, `${p} ${why}`).toBeGreaterThan(5);
        expect(`${w.title} ${w.text}`).not.toMatch(/token|API|error|undefined/);
      }
  });
  it("reads a workspace saved before accounts were real", () => {
    const { names: _n, open: _o, sends: _s, ...old } = newWorkspace({ name: "Old", kind: "food" }, now);
    expect(workspaceSchema.parse(old)).toMatchObject({ names: {}, open: [], sends: [] });
  });
  it("shows every ending in the sample, each matching its post", () => {
    const ws = demoWorkspace(now);
    expect(workspaceSchema.safeParse(ws).success).toBe(true);
    expect(new Set(ws.sends.map((s) => s.status))).toEqual(new Set(["sent", "failed", "inbox", "unsure"]));
    const want = { d5: "published", d6: "failed", d7: "sent", d9: "failed" } as const;
    for (const [id, status] of Object.entries(want)) expect(post(ws, id).status, id).toBe(status);
  });
});
