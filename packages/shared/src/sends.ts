import { z } from "zod";
import { goesOutAt } from "./content";
import { PLATFORMS, PLATFORM_NAME, type Platform, type Post, type Send, type SendWhy, type Workspace } from "./schema";

/* Where an approved post goes, and what happened there. One Send is one post on one platform, so nothing can go to the
   same place twice. */

/** Sends that still count. A stopped one was called off before it went. */
export const sendsOf = (ws: Pick<Workspace, "sends">, post: string): Send[] => ws.sends.filter((s) => s.post === post && s.status !== "stopped").sort((a, b) => PLATFORMS.indexOf(a.platform) - PLATFORMS.indexOf(b.platform));
export const sendId = (post: string, platform: Platform) => `${post}-${platform}`;

/** Accounts a post can go to right now. One that is signed out can't take anything until it is connected again. */
export const connected = (ws: Pick<Workspace, "accounts">) => PLATFORMS.filter((p) => ws.accounts[p] === "on");
/** Where a post can still go: accounts that are on and don't have it already. */
export const placesFor = (ws: Workspace, post: string) => connected(ws).filter((p) => !sendsOf(ws, post).some((s) => s.platform === p && s.status !== "failed" && s.status !== "waiting"));

/** When an approved post goes out: its own time, or the next 5 PM once that has passed. */
export const sendTime = (post: Pick<Post, "goesOut">, now: Date) => (Date.parse(post.goesOut) > now.getTime() ? post.goesOut : goesOutAt(now, 0));

/** Where the post stands, worked out from its sends. One the owner still has to decide on stays theirs to decide. */
export function standing(post: Post, sends: readonly Send[]): Post["status"] {
  const has = (...of: Send["status"][]) => sends.some((s) => of.includes(s.status));
  if (!sends.length || post.status === "review" || post.status === "skipped") return post.status;
  if (has("waiting", "sending")) return "approved";
  if (has("failed", "unsure")) return "failed";
  return has("inbox") ? "sent" : "published";
}

type Change = Partial<Pick<Send, "status" | "due" | "at" | "link" | "why" | "mine">>;
/** Changes one post's sends and brings the post into line. `note` goes into its history. */
export function changeSends(ws: Workspace, post: string, change: (s: Send) => Change | null, now: Date, note = ""): Workspace {
  const sends = ws.sends.map((s) => {
    const next = s.post === post ? change(s) : null;
    return next ? { ...s, ...next } : s;
  });
  const next = { ...ws, sends };
  return {
    ...next,
    posts: ws.posts.map((p) => {
      if (p.id !== post) return p;
      const status = standing(p, sendsOf(next, post));
      return status === p.status && !note ? p : { ...p, status, history: note ? [...p.history, { at: now.toISOString(), text: note }] : p.history };
    }),
  };
}

export type Landed = { status: "sent" | "inbox"; link: string | null } | { status: "failed" | "unsure"; why: SendWhy };
/** Writes down what a platform said about one send. */
export function land(ws: Workspace, id: string, got: Landed, now: Date): Workspace {
  const send = ws.sends.find((s) => s.id === id);
  if (!send) return ws;
  const name = PLATFORM_NAME[send.platform];
  const at = now.toISOString();
  const note = got.status === "sent" ? `Posted on ${name}` : got.status === "inbox" ? `Sent to your ${name} inbox` : got.status === "unsure" ? `We couldn’t tell if it went out on ${name}` : `It didn’t go out on ${name}`;
  return changeSends(ws, send.post, (s) => (s.id === id ? { status: got.status, at, link: "link" in got ? got.link : null, why: "why" in got ? got.why : null } : null), now, note);
}

/** How long ago a post may have been signed out of and still go by itself once the account is back. Older ones wait to be asked for. */
const CATCH_UP = 3 * 86_400_000;
/** An account has just been connected. Posts it missed while signed out go now, when it is the `same` account as before. */
export function accountOn(ws: Workspace, platform: Platform, name: string, now: Date, same = true): Workspace {
  let next: Workspace = { ...ws, accounts: { ...ws.accounts, [platform]: "on" }, names: { ...ws.names, [platform]: name } };
  for (const s of ws.sends)
    if (same && s.platform === platform && s.status === "failed" && s.why === "signed_out" && now.getTime() - Date.parse(s.due) < CATCH_UP)
      next = changeSends(next, s.post, (x) => (x.id === s.id ? { status: "waiting", due: now.toISOString(), why: null } : null), now, `${PLATFORM_NAME[platform]} is connected again, so it goes now`);
  return next;
}
/** It is disconnected. Anything still waiting to go there is called off. */
export function accountOff(ws: Workspace, platform: Platform, now: Date, note = `You disconnected ${PLATFORM_NAME[platform]}, so it won’t go there`): Workspace {
  const { [platform]: _, ...names } = ws.names;
  let next: Workspace = { ...ws, accounts: { ...ws.accounts, [platform]: "off" }, names };
  for (const s of ws.sends) if (s.platform === platform && s.status === "waiting") next = changeSends(next, s.post, (x) => (x.id === s.id ? { status: "stopped" } : null), now, note);
  return next;
}

/** Why something didn't go, in the staff's words. `fix` is what the owner can do about it. */
export function whyWords(why: SendWhy, platform: Platform): { title: string; text: string; fix: "connect" | "retry" | "edit" } {
  const name = PLATFORM_NAME[platform];
  const title = `${name} didn’t take it`;
  switch (why) {
    case "signed_out":
      return { title, text: "It signed you out before I could post. Connect it again and I’ll send this one straight away.", fix: "connect" };
    case "permission":
      return { title, text: `${name} says I’m not allowed to post there. Connect it again and leave every box ticked.`, fix: "connect" };
    case "restricted":
      return { title, text: `${name} has limited your account. Open ${name}, do what it asks, then try again.`, fix: "retry" };
    case "picture":
      return { title, text: `${name} can’t use this picture. Share this one yourself with another picture, or leave it.`, fix: "edit" };
    case "words":
      return { title, text: `${name} won’t take these words. Change them and approve it again.`, fix: "edit" };
    case "limit":
      return { title, text: platform === "tiktok" ? "Five posts are already waiting in your TikTok inbox. Finish or delete some there, then try again." : `You’ve reached ${name}’s limit for today. Try again tomorrow.`, fix: "retry" };
    case "late":
      return { title: `It missed its time on ${name}`, text: "I couldn’t send it when it was due, and I didn’t want to post it at an odd hour. Shall I send it now?", fix: "retry" };
    case "down":
      return { title, text: `${name} wasn’t answering. Nothing went out, so it’s safe to try again.`, fix: "retry" };
    case "refused":
      return { title, text: `${name} turned this post down and didn’t say why. Change the words, or try again.`, fix: "retry" };
    case "unsure":
      return { title: `Did it go out on ${name}?`, text: `${name} stopped answering while I was posting. Have a look there, so nothing goes out twice.`, fix: "retry" };
  }
}

/** For the admin, in a few words. */
export const WHY_SHORT: Record<SendWhy, string> = {
  signed_out: "Signed out",
  permission: "Not allowed to post",
  restricted: "Account limited",
  picture: "Picture refused",
  words: "Words refused",
  limit: "Limit reached",
  late: "Missed its time",
  down: "No answer",
  refused: "Post refused",
  unsure: "Not sure it went out",
};

/** What each platform is asked for, and what it isn't, before anyone signs in. */
export const ASKS: Record<Platform, { can: string[]; cannot: string[]; needs: { title: string; text: string } }> = {
  instagram: {
    can: ["Post what you’ve approved", "See your account name"],
    cannot: ["Post anything you haven’t approved", "Read your messages", "Change or delete what’s already there"],
    needs: { title: "It must be a business or creator account", text: "It’s free to switch. In Instagram, open Settings, then Account type." },
  },
  facebook: {
    can: ["Post what you’ve approved on your Page", "See your Page’s name and posts"],
    cannot: ["Post anything you haven’t approved", "Read your messages", "Touch your own profile"],
    needs: { title: "It must be a Page you manage", text: "Facebook doesn’t let us post to a personal profile. Leave every box ticked when it asks." },
  },
  tiktok: {
    can: ["Put what you’ve approved in your TikTok inbox", "See your account name"],
    cannot: ["Post by itself. You tap Post in TikTok", "Read your messages", "Change or delete what’s already there"],
    needs: { title: "You finish each one in TikTok", text: "You need TikTok on your phone, up to date. It tells you when a post is waiting." },
  },
};

export const platformSchema = z.enum(PLATFORMS);
export const connectSchema = z.object({
  /** The post they came from, so they land back on it. */
  post: z.string().max(40).regex(/^[a-z]\d+$/).optional(),
});
export const finishSchema = z.object({ code: z.string().min(1).max(4000), state: z.string().min(20).max(200) });
export const choosePageSchema = z.object({ state: z.string().min(20).max(200), page: z.string().min(1).max(100) });
/** `pages` when there is more than one Facebook Page and the owner has to say which. */
export type Finished = { name?: string; post: string | null; pages?: { id: string; name: string }[] };
