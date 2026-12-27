import { z } from "zod";
import { goesOutAt, makePost, nextIdea, stockPhotos } from "./content";
import { answer } from "./helper";
import { freePostsLeft, talk, untouched, type Result } from "./rules";
import { endTags, withTags } from "./tags";
import { REVIEW_MAX, websiteSchema, type Post, type Words, type Workspace } from "./schema";

/* Writing: what an owner can ask for, what may never be made up, and how the new words go into the records. The words
   themselves come from the server. */

export const HOWS = ["shorter", "warmer", "fun", "offer", "idea"] as const;
export type How = (typeof HOWS)[number];
export const HOW_NAME: Record<How, string> = { shorter: "Shorter", warmer: "Warmer", fun: "More fun", offer: "Say what we offer", idea: "A new idea" };

export const writeSchema = z.discriminatedUnion("type", [
  z
    .object({ type: z.literal("change"), id: z.string().min(1).max(40), version: z.number().int().positive(), how: z.enum(HOWS).nullable(), text: z.string().trim().max(300, "Keep it under 300 characters") })
    .refine((c) => c.how || c.text, { path: ["text"], message: "Choose one, or say it in your own words" }),
  z.object({ type: z.literal("chat"), text: z.string().trim().min(1, "Type a message first").max(500, "Keep it under 500 characters") }),
  z.object({ type: z.literal("site"), website: websiteSchema.refine((w) => w !== "", "Enter your website first") }),
  /** The next post, written without being asked. */
  z.object({ type: z.literal("next") }),
]);
export type Write = z.infer<typeof writeSchema>;
/** `facts` is what a website said. Nothing is kept until the owner says so. */
export type Written = { said: string; ws: Workspace; facts?: string[] };

const no = (error: string): Result => ({ ok: false, error });

/** The post the staff should write now without being asked: one to write again, "new" for another, or null.
    Never more than the owner could still approve, so nothing is paid for that can't be used. */
export function nextToWrite(ws: Workspace): string | "new" | null {
  const left = freePostsLeft(ws);
  const told = !!ws.business.about || ws.knows.facts.length > 0;
  if (!ws.writing || ws.demo || ws.stopped || ws.social.paused || !left || !(told || ws.business.goal)) return null;
  const review = ws.posts.filter((p) => p.status === "review").sort((a, b) => a.goesOut.localeCompare(b.goesOut));
  // Our own ready-made words are replaced once the staff know something about the business, and only if nobody has touched them.
  const ready = review.find((p) => p.by === "ready" && untouched(p));
  if (ready && told) return ready.id;
  return review.length < Math.min(3, left) ? "new" : null;
}

/** Puts new words into a post, keeping the old ones so they can be put back. `note` is empty when nobody asked. */
export function rewrite(ws: Workspace, id: string, version: number, words: Words, note: string, now: Date): Result {
  const post = ws.posts.find((p) => p.id === id);
  if (!post) return no("That post is no longer here.");
  if (post.status !== "review" || post.version !== version) return no("This post changed while I was writing, so I left it alone.");
  const { topic, caption, image, imageAlt, why, by, left } = post;
  const next: Post = {
    ...post,
    ...words,
    version: post.version + 1,
    approvedVersion: null,
    change: note ? { note, from: { topic, caption, image, imageAlt, why, by, left } } : null,
    history: [...post.history, { at: now.toISOString(), text: note ? "You asked for a change" : `${ws.social.name} wrote it for you` }],
  };
  return { ok: true, said: note, ws: { ...ws, posts: ws.posts.map((p) => (p.id === id ? next : p)) } };
}

/** A changed post keeps the hashtags it had, so one the owner took off never comes back by itself. */
export const sameTags = (caption: string, before: string) => withTags(caption, endTags(before));

/** Adds a post to check, on the first day after everything already planned. */
export function addPost(ws: Workspace, words: Words, now: Date): { ws: Workspace; id: string } | null {
  if (ws.posts.filter((p) => p.status === "review").length >= REVIEW_MAX) return null;
  const id = `p${Math.max(0, ...ws.posts.map((p) => Number(p.id.replace(/\D/g, "")))) + 1}`;
  const soon = goesOutAt(now, 0);
  const last = ws.posts.filter((p) => p.status === "review" || p.status === "approved").reduce((a, p) => (p.goesOut > a ? p.goesOut : a), "");
  const goesOut = last < soon ? soon : new Date(Date.parse(last) + 86_400_000).toISOString();
  const post = makePost(id, words, now, 0, { goesOut, history: [{ at: now.toISOString(), text: `${ws.social.name} wrote it for you` }] });
  return { id, ws: { ...ws, posts: [...ws.posts, post] } };
}

/** The pictures a post may use: the owner's own, or ours when they have none. */
export const picturesFor = (ws: Workspace) => {
  const own = ws.photos.filter((p) => p.about);
  return own.length ? own.map(({ src, about }) => ({ src, about })) : stockPhotos(ws.business.kind);
};
export const isOwnPhoto = (ws: Workspace, src: string) => src.startsWith("/me/photos/") || ws.photos.some((p) => p.src === src);

/* ── Never made up ───────────────────────────────────────────────────────────────────────────────────────────────── */
const NUMBER = /\d[\d,]*(?:\.\d+)?(?:\s?[km]\b)?/gi;
const amount = (t: string) => {
  const n = parseFloat(t.replace(/[,\s]/g, ""));
  return /k$/i.test(t) ? n * 1000 : /m$/i.test(t) ? n * 1_000_000 : n;
};
const MONEY = /(?:₦|\bNGN|\bN(?=\d)|[$£€])\s?\d[\d,]*(?:\.\d+)?(?:\s?[km]\b)?|\d[\d,]*(?:\.\d+)?\s?[km]?\s?(?:naira|dollars|pounds)\b|\d+(?:\.\d+)?\s?(?:%|per\s?cent\b)/gi;
const PHONE = /\+?\d[\d\s()-]{8,}\d/g;
const LINK = /(?:https?:\/\/|www\.)[^\s]+|\b[a-z0-9-]+\.(?:com|ng|org|net|io|co|app|shop|store|africa)\b[^\s]*/gi;
/** A promise, and what the owner must have said for it to be true. */
const PROMISES: readonly [RegExp, RegExp][] = [
  [/free (?:\w+ )?(?:delivery|shipping)|(?:deliver\w*|ship\w*)[^.\n]{0,20}\bfree\b/i, /free[^\n]{0,60}(?:deliver|ship)|(?:deliver|ship)[^\n]{0,60}free/i],
  [/\bdiscounts?\b|half[- ]price|buy one,? get|\bprice(?:s)? (?:cut|drop|slashed)/i, /discount|half|buy one|\boff\b|sale|promo|cut|drop/i],
  [/\bguarantee\w*|money[- ]back|\bwarrant(?:y|ies)\b|\brefunds?\b/i, /guarantee|money[- ]back|warrant|refund/i],
];

/** Claims in `words` that nothing in `known` backs up. This is checked here, whatever the writer was told. */
export function madeUp(words: string, known: string): string[] {
  const numbers = new Set((known.match(NUMBER) ?? []).map(amount));
  const digits = known.replace(/\D/g, "");
  const has = known.toLowerCase();
  const host = (l: string) => l.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0]!.replace(/[.,!)]+$/, "");
  return [
    ...(words.match(MONEY) ?? []).filter((m) => !numbers.has(amount(m.match(NUMBER)![0]))),
    ...(words.match(PHONE) ?? []).filter((p) => !digits.includes(p.replace(/\D/g, "").slice(-10))),
    ...(words.match(LINK) ?? []).filter((l) => !has.includes(host(l))),
    ...PROMISES.flatMap(([says, backed]) => (says.test(words) && !backed.test(known) ? [words.match(says)![0]] : [])),
  ].map((s) => s.trim());
}

/** The owner's "never say" words that slipped in. */
export const banned = (words: string, never: string) =>
  never
    .split(/[,\n]/)
    .map((w) => w.trim())
    .filter((w) => w && new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu").test(words));

/* ── The sample shop ─────────────────────────────────────────────────────────────────────────────────────────────── */
/* Strangers can open as many samples as they like, so nothing there is paid for. These words are ready-made, and they only
   use the facts the sample shop has. */
const END = "\n\nAda Homes\n#AdaHomes #LagosHomes #MadeToOrder";
const SAMPLE: Record<Exclude<How, "idea">, { caption: string; note: string }> = {
  shorter: { caption: `A room starts with one good seat.\n\nWant one? Send us a message.${END}`, note: "I cut it down to the one thing that matters." },
  warmer: { caption: `Home is where the day slows down.\n\nEvery seat we make is built to order here in Lagos, for the family who will live with it.\n\nTell us about your room.${END}`, note: "I made it about the family, not the furniture." },
  fun: { caption: `Your living room called. It wants a better seat.\n\nWe make them to order, right here in Lagos.\n\nSend us a photo of your room and tell us what it’s missing.${END}`, note: "I gave it a joke to open with." },
  offer: { caption: `Made to order in Lagos, and delivered free within the city.\n\nSofas start from ₦450,000 and take three weeks.\n\nWant one? Send us a message.${END}`, note: "I used what you told me about prices and delivery." },
};
export function sampleChange(ws: Workspace, id: string, version: number, how: How | null, now: Date): Result {
  const post = ws.posts.find((p) => p.id === id);
  if (how === "idea") return rewrite(ws, id, version, { ...nextIdea(ws, post), by: "staff" }, "Here’s a different idea.", now);
  const { caption, note } = SAMPLE[how ?? "warmer"];
  const words: Words = { topic: post?.topic ?? "", image: post?.image ?? "", imageAlt: post?.imageAlt ?? "", why: post?.why ?? "", by: "staff", left: null, caption: sameTags(caption, post?.caption ?? "") };
  return rewrite(ws, id, version, words, how ? note : "This is the sample shop, so I used ready-made words. In your own shop I follow what you type.", now);
}
export function sampleChat(ws: Workspace, text: string, now: Date): Workspace {
  if (!/\b(post|write|make|create|another)\b/i.test(text) || /without me|by itself|ready|waiting/i.test(text)) return talk(ws, text, { text: answer(ws, text, now) });
  const used = new Set(ws.posts.map((p) => p.topic));
  let idea = nextIdea(ws);
  for (let i = 0; i < 6 && used.has(idea.topic); i++) idea = nextIdea(ws, idea);
  const words: Words = /deliver/i.test(text)
    ? { ...idea, topic: "Free delivery in Lagos", caption: `Choose it. We make it. We bring it to your door.\n\nDelivery within Lagos is free, and orders take three weeks.\n\nWhere would yours go?${END}`, why: "People ask about delivery before they buy.", by: "staff" }
    : { ...idea, by: "staff" };
  const done = addPost(ws, words, now);
  return done
    ? talk(done.ws, text, { text: "Done. It’s waiting for you to check. This is the sample shop, so the words are ready-made.", post: done.id })
    : talk(ws, text, { text: "You have plenty waiting already. Check a few first, then ask me again." });
}
