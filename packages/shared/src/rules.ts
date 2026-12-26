import {
  FREE_POSTS,
  captionSchema,
  replySchema,
  hoursSchema,
  sellsSchema,
  type Hours,
  type Lead,
  type LeadStatus,
  type Platform,
  type Post,
  type PostStatus,
  type Workspace,
} from "./schema";
import { answer } from "./helper";
import { nextIdea } from "./content";

/* What may happen to a workspace. Screens call `act`; the server will call the same function inside its transaction,
   so a rule is written, tested and changed once. */

export type Action =
  | { type: "post.edit"; id: string; caption: string }
  | { type: "post.approve"; id: string; version: number }
  | { type: "post.recall"; id: string }
  | { type: "post.another"; id: string }
  | { type: "post.skip"; id: string }
  | { type: "post.retry"; id: string }
  | { type: "post.posted"; id: string }
  | { type: "lead.move"; id: string; to: LeadStatus }
  | { type: "lead.reply"; id: string; text: string }
  | { type: "staff.pause"; paused: boolean }
  | { type: "staff.hours"; hours: Hours }
  | { type: "business.sells"; sells: string }
  | { type: "account.set"; platform: Platform; on: boolean }
  | { type: "sales.wait" }
  | { type: "tour.seen" }
  | { type: "ask"; text: string };

export type Result = { ok: true; ws: Workspace; said: string } | { ok: false; error: string };

const no = (error: string): Result => ({ ok: false, error });

const POST_MOVES: Record<PostStatus, readonly PostStatus[]> = {
  review: ["approved", "skipped"],
  approved: ["review", "sent", "published", "failed"],
  sent: ["published", "failed"],
  failed: ["approved", "review", "skipped"],
  published: [],
  skipped: [],
};
export const canMovePost = (from: PostStatus, to: PostStatus) => POST_MOVES[from].includes(to);

const LEAD_MOVES: Record<LeadStatus, readonly LeadStatus[]> = {
  new: ["contacted", "won", "lost", "not_a_lead"],
  contacted: ["won", "lost", "not_a_lead"],
  won: ["contacted"],
  lost: ["contacted"],
  not_a_lead: ["new"],
};
export const canMoveLead = (from: LeadStatus, to: LeadStatus) => LEAD_MOVES[from].includes(to);

export const freePostsLeft = (ws: Workspace) =>
  Math.max(0, FREE_POSTS - ws.posts.filter((p) => ["approved", "sent", "published", "failed"].includes(p.status)).length);

export const nextToReview = (ws: Workspace): Post | undefined =>
  ws.posts.filter((p) => p.status === "review").sort((a, b) => a.goesOut.localeCompare(b.goesOut))[0];

/** What is left of the optional setup. Worked out from the records, never stored as a tick. */
export const setupLeft = (ws: Workspace) => [
  { id: "sells", label: "Say what you sell", done: ws.business.sells !== "" },
  { id: "hours", label: "Choose working hours", done: ws.social.hoursSet },
  { id: "accounts", label: "Connect an account", done: Object.values(ws.accounts).includes("on") },
];

export function act(ws: Workspace, a: Action, now: Date): Result {
  const at = now.toISOString();
  const changePost = (id: string, change: (p: Post) => Partial<Post> | string, note: string, said: string): Result => {
    const post = ws.posts.find((p) => p.id === id);
    if (!post) return no("That post is no longer here.");
    const next = change(post);
    if (typeof next === "string") return no(next);
    const done = { ...post, ...next, history: [...post.history, { at, text: note }] };
    return { ok: true, said, ws: { ...ws, posts: ws.posts.map((p) => (p.id === id ? done : p)) } };
  };
  const move = (p: Post, to: PostStatus, more: Partial<Post> = {}) =>
    canMovePost(p.status, to) ? { status: to, ...more } : "This post has already moved on.";

  switch (a.type) {
    case "post.edit": {
      const words = captionSchema.safeParse(a.caption);
      if (!words.success) return no(words.error.issues[0]?.message ?? "Check the words.");
      const post = ws.posts.find((p) => p.id === a.id);
      if (post?.caption === words.data) return { ok: true, ws, said: "No changes to save." };
      return changePost(
        a.id,
        (p) =>
          p.status === "review" || canMovePost(p.status, "review")
            ? { caption: words.data, status: "review", version: p.version + 1, approvedVersion: null, problem: null }
            : "This post can’t be changed any more.",
        "You changed the words",
        "Your changes are saved.",
      );
    }
    case "post.approve": {
      const post = ws.posts.find((p) => p.id === a.id);
      // A second tap is not a second approval.
      if (post && post.approvedVersion === a.version) return { ok: true, ws, said: "Already approved." };
      if (post && post.version !== a.version) return no("This post has changed. Read it again before you approve it.");
      if (post?.status === "review" && freePostsLeft(ws) === 0) return no("You’ve used your free posts. Plans open soon.");
      return changePost(a.id, (p) => move(p, "approved", { approvedVersion: p.version }), "You approved it", "Approved.");
    }
    case "post.recall":
      return changePost(
        a.id,
        (p) => (p.status === "approved" ? { status: "review", approvedVersion: null } : "This post has already gone out."),
        "You took back the approval",
        "Back in review.",
      );
    case "post.another":
      return changePost(
        a.id,
        (p) =>
          p.status === "review"
            ? { ...nextIdea(ws.business, p), version: p.version + 1, approvedVersion: null }
            : "Only a post in review can be replaced.",
        "You asked for another",
        "Here’s another one.",
      );
    case "post.skip":
      return changePost(a.id, (p) => move(p, "skipped"), "You skipped it", "Skipped.");
    case "post.retry":
      return changePost(
        a.id,
        (p) => (p.status === "failed" ? { status: "approved", problem: null } : "This post doesn’t need another try."),
        "You asked to try again",
        "We’ll try again.",
      );
    case "post.posted":
      return changePost(a.id, (p) => move(p, "published", { problem: null }), "You marked it as posted", "Marked as posted.");
    case "lead.move": {
      const lead = ws.leads.find((l) => l.id === a.id);
      if (!lead) return no("That lead is no longer here.");
      if (lead.status === a.to) return { ok: true, ws, said: "Already done." };
      if (!canMoveLead(lead.status, a.to)) return no("This lead can’t move there.");
      const next: Lead = { ...lead, status: a.to };
      return { ok: true, said: "Lead updated.", ws: { ...ws, leads: ws.leads.map((l) => (l.id === a.id ? next : l)) } };
    }
    case "lead.reply": {
      const text = replySchema.safeParse(a.text);
      if (!text.success) return no(text.error.issues[0]?.message ?? "Check the reply.");
      const lead = ws.leads.find((l) => l.id === a.id);
      if (!lead) return no("That lead is no longer here.");
      if (lead.replyBy <= at) return no("Time to reply has ended on this one.");
      if (lead.status !== "new" && lead.status !== "contacted") return no("This lead is closed. Move it back first.");
      const next: Lead = { ...lead, status: "contacted", reply: "", talk: [...lead.talk, { from: "you", text: text.data, at }] };
      return { ok: true, said: "Reply sent.", ws: { ...ws, leads: ws.leads.map((l) => (l.id === a.id ? next : l)) } };
    }
    case "staff.pause":
      return {
        ok: true,
        said: a.paused ? "Paused. Nothing new will be made or sent." : "Back at work.",
        ws: { ...ws, social: { ...ws.social, paused: a.paused } },
      };
    case "staff.hours": {
      const hours = hoursSchema.safeParse(a.hours);
      if (!hours.success) return no(hours.error.issues[0]?.message ?? "Check the hours.");
      return { ok: true, said: "Working hours saved.", ws: { ...ws, social: { ...ws.social, hours: hours.data, hoursSet: true } } };
    }
    case "business.sells": {
      const sells = sellsSchema.safeParse(a.sells);
      if (!sells.success) return no(sells.error.issues[0]?.message ?? "Check what you wrote.");
      return { ok: true, said: "Saved.", ws: { ...ws, business: { ...ws.business, sells: sells.data } } };
    }
    case "account.set":
      return {
        ok: true,
        said: a.on ? "Connected." : "Disconnected.",
        ws: { ...ws, accounts: { ...ws.accounts, [a.platform]: a.on ? "on" : "off" } },
      };
    case "sales.wait":
      return { ok: true, said: "You’re on the waiting list.", ws: { ...ws, salesWaiting: true } };
    case "tour.seen":
      return { ok: true, said: "", ws: { ...ws, tourSeen: true } };
    case "ask": {
      const text = a.text.trim().slice(0, 500);
      if (!text) return no("Type a question first.");
      const n = ws.chat.length;
      return {
        ok: true,
        said: "",
        ws: {
          ...ws,
          chat: [...ws.chat, { id: `c${n}`, from: "you", text }, { id: `c${n + 1}`, from: "tenrota", text: answer(ws, text, now) }],
        },
      };
    }
  }
}
