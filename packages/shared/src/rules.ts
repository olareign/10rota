import { z } from "zod";
import {
  CAPTION_MAX,
  PLATFORM_NAME,
  LEAD_STATUSES,
  PLATFORMS,
  captionSchema,
  replySchema,
  hoursSchema,
  aboutSchema,
  introSchema,
  staffNameSchema,
  factSchema,
  voiceSchema,
  websiteSchema,
  FACTS_MAX,
  LOOKS,
  type Lead,
  type LeadStatus,
  type Post,
  type PostStatus,
  type Platform,
  type Send,
  type Workspace,
} from "./schema";
import { answer } from "./helper";
import { firstPosts, nextIdea } from "./content";
import { changeSends, connected, placesFor, sendId, sendTime, sendsOf, standing } from "./sends";
import { readTags, retag, savedTags, tagsSchema } from "./tags";

/* What may happen to a workspace. The server calls `act` inside its transaction, and the screens use the same
   checks, so a rule is written, tested and changed once. */

const id = z.string().min(1).max(40);
/** Everything a person can ask for. The words inside are checked again, with a helpful message, by `act`. */
export const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("post.edit"), id, caption: z.string().max(CAPTION_MAX * 2) }),
  z.object({ type: z.literal("post.approve"), id, version: z.number().int().positive(), /** Where it goes. Every connected account when left out. */ to: z.array(z.enum(PLATFORMS)).max(PLATFORMS.length).optional() }),
  z.object({ type: z.literal("post.recall"), id }),
  z.object({ type: z.literal("post.another"), id }),
  z.object({ type: z.literal("post.back"), id }),
  z.object({ type: z.literal("post.skip"), id }),
  z.object({ type: z.literal("post.retry"), id, platform: z.enum(PLATFORMS).optional() }),
  z.object({ type: z.literal("post.posted"), id, platform: z.enum(PLATFORMS).optional() }),
  z.object({ type: z.literal("lead.move"), id, to: z.enum(LEAD_STATUSES) }),
  z.object({ type: z.literal("lead.reply"), id, text: z.string().max(2000) }),
  z.object({ type: z.literal("staff.pause"), paused: z.boolean() }),
  z.object({ type: z.literal("staff.hours"), hours: hoursSchema }),
  z.object({ type: z.literal("staff.look"), look: z.enum(LOOKS), name: z.string().max(100) }),
  introSchema.extend({ type: z.literal("business.intro") }),
  z.object({ type: z.literal("business.about"), about: z.string().max(1200), website: z.string().max(400) }),
  z.object({ type: z.literal("website"), website: z.string().max(400) }),
  z.object({ type: z.literal("facts.add"), facts: z.array(z.string().max(400)).min(1).max(FACTS_MAX) }),
  z.object({ type: z.literal("facts.remove"), id }),
  z.object({ type: z.literal("voice"), tone: z.string().max(40), never: z.string().max(400) }),
  z.object({ type: z.literal("tags"), tags: z.string().max(400) }),
  z.object({ type: z.literal("sales.wait") }),
  z.object({ type: z.literal("tour.seen") }),
  z.object({ type: z.literal("ask"), text: z.string().max(1000) }),
], "This page is out of date. Refresh it, then try again.");
export type Action = z.infer<typeof actionSchema>;

/** Anything that leaves 10rota in the business's name waits until we know whose email it is. */
export const needsEmail = (a: Action) => ["post.approve", "post.retry", "post.posted", "lead.reply"].includes(a.type);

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
  Math.max(0, ws.freePosts - ws.posts.filter((p) => ["approved", "sent", "published", "failed"].includes(p.status)).length);

export const nextToReview = (ws: Workspace): Post | undefined =>
  ws.posts.filter((p) => p.status === "review").sort((a, b) => a.goesOut.localeCompare(b.goesOut))[0];

/** What is left of the optional setup. Worked out from the records, never stored as a tick. */
export const setupLeft = (ws: Workspace) => [
  { id: "about", label: "Tell us about your business", done: ws.business.about !== "" },
  { id: "hours", label: "Choose working hours", done: ws.social.hoursSet },
  { id: "accounts", label: "Connect an account", done: Object.values(ws.accounts).includes("on") },
];

/** Nobody has worked on this post yet. New hashtags alone don't count, so its version can be higher than 1. */
export const untouched = (p: Post) => p.history.length === 1;

/** Adds a question and its answer to the chat. */
export function talk(ws: Workspace, asked: string, { text, post = null, picks = [] }: { text: string; post?: string | null; picks?: string[] }): Workspace {
  const n = Number(ws.chat.at(-1)?.id.slice(1) ?? -1) + 1;
  return { ...ws, chat: [...ws.chat, { id: `c${n}`, from: "you", text: asked, post: null, picks: [] }, { id: `c${n + 1}`, from: "staff", text, post, picks }] };
}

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

  const busy = (id: string) => ws.sends.some((s) => s.post === id && s.status === "sending");
  const BUSY = "It’s going out right now. Give it a moment.";
  /** Calls off whatever hasn't gone yet. */
  const callOff = (r: Result, id: string, which: Send["status"][] = ["waiting"]): Result =>
    r.ok ? { ...r, ws: { ...r.ws, sends: r.ws.sends.map((s) => (s.post === id && which.includes(s.status) ? { ...s, status: "stopped" as const } : s)) } } : r;

  if (ws.stopped && a.type !== "tour.seen") return no("This account is stopped, so nothing can be changed. Please contact 10rota.");
  switch (a.type) {
    case "post.edit": {
      const words = captionSchema.safeParse(a.caption);
      if (!words.success) return no(words.error.issues[0]?.message ?? "Check the words.");
      const post = ws.posts.find((p) => p.id === a.id);
      if (post?.caption === words.data) return { ok: true, ws, said: "No changes to save." };
      if (busy(a.id)) return no(BUSY);
      if (sendsOf(ws, a.id).some((s) => s.status === "unsure")) return no("Say if it went out first. Then you can change the words.");
      return callOff(changePost(
        a.id,
        (p) =>
          p.status === "review" || canMovePost(p.status, "review")
            ? { caption: words.data, status: "review", version: p.version + 1, approvedVersion: null, problem: null, change: null }
            : "This post can’t be changed any more.",
        "You changed the words",
        "Your changes are saved.",
      ), a.id, ["waiting", "failed"]);
    }
    case "post.approve": {
      const post = ws.posts.find((p) => p.id === a.id);
      const gone = a.to?.find((p) => ws.accounts[p] !== "on");
      if (gone) return no(`${PLATFORM_NAME[gone]} isn’t connected any more. Check where it goes.`);
      const had = (p: Platform) => sendsOf(ws, a.id).some((s) => s.platform === p);
      // A second tap is not a second approval. It can still add a place the post wasn't going to.
      const again = post && post.approvedVersion === a.version;
      const to = placesFor(ws, a.id).filter((p) => (again ? a.to?.includes(p) && !had(p) : (a.to?.includes(p) ?? true)));
      if (again && (post.status !== "approved" || !to.length)) return { ok: true, ws, said: "Already approved." };
      if (post && post.version !== a.version) return no("This post has changed. Read it again before you approve it.");
      if (post?.status === "review" && freePostsLeft(ws) === 0) return no("You’ve used your free posts. Plans open soon.");
      // With no account connected it is still theirs to share, so nothing has to be chosen.
      if (!again && connected(ws).length && !to.length) return no("Choose where it goes first, or skip it.");
      const done = changePost(
        a.id,
        (p) => {
          const time = to.length ? { goesOut: sendTime(p, now) } : {};
          return again ? time : move(p, "approved", { approvedVersion: p.version, change: null, ...time });
        },
        again ? `You added ${to.map((p) => PLATFORM_NAME[p]).join(" and ")}` : "You approved it",
        again ? "Added." : "Approved.",
      );
      if (!done.ok) return done;
      const due = done.ws.posts.find((p) => p.id === a.id)!.goesOut;
      // One for each place, made once. Approving again after a change uses the same one, so it can never go twice.
      const sends: Send[] = to.map((platform) => ({ id: sendId(a.id, platform), post: a.id, platform, status: "waiting", due, at: null, link: null, why: null, mine: false }));
      return { ...done, ws: { ...done.ws, sends: [...ws.sends.filter((s) => !sends.some((n) => n.id === s.id)), ...sends] } };
    }
    case "post.recall":
      if (busy(a.id)) return no(BUSY);
      if (sendsOf(ws, a.id).some((s) => s.status !== "waiting" && s.status !== "failed")) return no("This post has already gone out.");
      return callOff(changePost(
        a.id,
        (p) => (p.status === "approved" ? { status: "review", approvedVersion: null } : "This post has already gone out."),
        "You took back the approval",
        "Back in review.",
      ), a.id, ["waiting", "failed"]);
    case "post.another":
      return changePost(
        a.id,
        (p) =>
          p.status === "review"
            ? { ...nextIdea(ws, p), version: p.version + 1, approvedVersion: null, change: null }
            : "Only a post in review can be replaced.",
        "You asked for another",
        "Here’s another one.",
      );
    case "post.back":
      return changePost(
        a.id,
        (p) =>
          p.status !== "review" ? "This post has already moved on." : p.change ? { ...p.change.from, change: null, version: p.version + 1 } : "There’s nothing to put back.",
        "You put the earlier words back",
        "It’s back how it was.",
      );
    case "post.skip": {
      const out = sendsOf(ws, a.id).filter((s) => s.status === "sent" || s.status === "inbox");
      const post = ws.posts.find((p) => p.id === a.id);
      // Part of it is out. Only the part that didn't go is left.
      if ((post?.status === "failed" || post?.status === "review") && out.length) return callOff(changePost(a.id, (p) => ({ status: standing({ ...p, status: "approved" }, out), change: null }), "You left the rest", "Left as it is."), a.id, ["failed", "unsure"]);
      return callOff(changePost(a.id, (p) => move(p, "skipped"), "You skipped it", "Skipped."), a.id, ["waiting", "failed", "unsure"]);
    }
    case "post.retry": {
      const stuck = sendsOf(ws, a.id).filter((s) => (s.status === "failed" || (s.status === "unsure" && a.platform)) && (!a.platform || s.platform === a.platform));
      if (stuck.length) {
        const out = stuck.find((s) => ws.accounts[s.platform] !== "on");
        if (out) return no(`Connect ${PLATFORM_NAME[out.platform]} first.`);
        return { ok: true, said: "I’ll send it now.", ws: changeSends(ws, a.id, (s) => (stuck.includes(s) ? { status: "waiting", due: at, why: null, link: null } : null), now, "You asked to try again") };
      }
      if (sendsOf(ws, a.id).length) return no("This post doesn’t need another try.");
      return changePost(
        a.id,
        (p) => (p.status === "failed" ? { status: "approved", problem: null } : "This post doesn’t need another try."),
        "You asked to try again",
        "We’ll try again.",
      );
    }
    case "post.posted": {
      if (busy(a.id)) return no(BUSY);
      const there = sendsOf(ws, a.id).filter((s) => s.status !== "sent" && (!a.platform || s.platform === a.platform));
      if (a.platform && !there.length) return sendsOf(ws, a.id).some((s) => s.platform === a.platform) ? { ok: true, ws, said: "Already marked." } : no("There’s nothing to mark there.");
      if (there.length)
        return { ok: true, said: "Marked as posted.", ws: changeSends(ws, a.id, (s) => (there.includes(s) ? { status: "sent", at, why: null, mine: true } : null), now, a.platform ? `You said it’s on ${PLATFORM_NAME[a.platform]}` : "You marked it as posted") };
      return changePost(a.id, (p) => move(p, "published", { problem: null }), "You marked it as posted", "Marked as posted.");
    }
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
    case "staff.look": {
      const name = staffNameSchema.safeParse(a.name);
      if (!name.success) return no(name.error.issues[0]?.message ?? "Check the name.");
      return { ok: true, said: `Say hello to ${name.data}.`, ws: { ...ws, social: { ...ws.social, look: a.look, name: name.data } } };
    }
    case "business.intro": {
      const business = { ...ws.business, name: a.name, kind: a.kind, goal: a.goal };
      // Posts nobody has touched yet are made again to fit. Anything the owner has worked on is left alone.
      const fresh = ws.posts.every((p) => p.status === "review" && untouched(p));
      return { ok: true, said: "Saved.", ws: { ...ws, business, posts: fresh ? firstPosts(business, now, savedTags({ ...ws, business })) : ws.posts } };
    }
    case "business.about": {
      const found = aboutSchema.safeParse(a);
      if (!found.success) return no(found.error.issues[0]?.message ?? "Check what you wrote.");
      return { ok: true, said: "Saved.", ws: { ...ws, business: { ...ws.business, ...found.data } } };
    }
    case "website": {
      const website = websiteSchema.safeParse(a.website);
      if (!website.success) return no(website.error.issues[0]?.message ?? "Check the website.");
      return { ok: true, said: "Saved.", ws: { ...ws, business: { ...ws.business, website: website.data } } };
    }
    case "facts.add": {
      const facts = [...ws.knows.facts];
      let n = Math.max(0, ...facts.map((f) => Number(f.id.slice(1))));
      let added = 0;
      for (const text of a.facts) {
        const fact = factSchema.safeParse(text);
        if (!fact.success) return no(fact.error.issues[0]?.message ?? "Check the fact.");
        if (facts.some((f) => f.text.toLowerCase() === fact.data.toLowerCase())) continue;
        if (facts.length === FACTS_MAX) return no(`You can keep ${FACTS_MAX} facts. Remove one first.`);
        facts.push({ id: `f${++n}`, text: fact.data });
        added++;
      }
      if (!added) return no("You’ve already added that.");
      return { ok: true, said: added === 1 ? "Added." : `${added} facts added.`, ws: { ...ws, knows: { ...ws.knows, facts } } };
    }
    case "facts.remove":
      return { ok: true, said: "Removed.", ws: { ...ws, knows: { ...ws.knows, facts: ws.knows.facts.filter((f) => f.id !== a.id) } } };
    case "voice": {
      const voice = voiceSchema.safeParse(a);
      if (!voice.success) return no(voice.error.issues[0]?.message ?? "Check what you wrote.");
      return { ok: true, said: "Saved.", ws: { ...ws, knows: { ...ws.knows, ...voice.data } } };
    }
    case "tags": {
      const found = tagsSchema.safeParse(a);
      if (!found.success) return no(found.error.issues[0]?.message ?? "Check your hashtags.");
      const tags = readTags(found.data.tags);
      const old = savedTags(ws);
      // Posts still waiting to be checked get them too. Anything approved stays exactly as the owner approved it.
      const posts = ws.posts.map((p) => {
        const caption = p.status === "review" ? retag(p.caption, old, tags, ws.business.name) : p.caption;
        return caption === p.caption ? p : { ...p, caption, version: p.version + 1, approvedVersion: null };
      });
      return { ok: true, said: "Hashtags saved.", ws: { ...ws, posts, knows: { ...ws.knows, tags } } };
    }
    case "sales.wait":
      return { ok: true, said: "You’re on the waiting list.", ws: { ...ws, salesWaiting: true } };
    case "tour.seen":
      return { ok: true, said: "", ws: { ...ws, tourSeen: true } };
    case "ask": {
      const text = a.text.trim().slice(0, 500);
      if (!text) return no("Type a question first.");
      return { ok: true, said: "", ws: talk(ws, text, { text: answer(ws, text, now) }) };
    }
  }
}
