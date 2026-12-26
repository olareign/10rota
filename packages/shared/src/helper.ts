import { showClock, showWhen } from "./format";
import { showPosts } from "./format";
import type { Workspace } from "./schema";
import { freePostsLeft, nextToReview } from "./rules";

/* Fixed answers from the business's own records, so they are always true. Used in the sample shop, and whenever the staff
   can't write. */

const TOPICS: [RegExp, (ws: Workspace, now: Date) => string][] = [
  [
    /without (me|my)|by itself|on (its|your) own|automatic|approv/i,
    () => "Nothing goes out until you approve it. If you change the words after approving, it comes back to you first.",
  ],
  [
    /next|today|ready|waiting|review/i,
    (ws, now) => {
      const p = nextToReview(ws);
      return p
        ? `“${p.topic}” is ready for you to check. If you approve it, it’s planned for ${showWhen(p.goesOut, now)}. You’ll find it on Home.`
        : "Nothing is waiting for you right now. Your next post will appear on Home.";
    },
  ],
  [
    /lead|buyer|customer|client/i,
    (ws) => {
      const n = ws.leads.filter((l) => l.status === "new").length;
      return n
        ? `You have ${n} new ${n === 1 ? "lead" : "leads"}. Open Leads to see what they said, with a reply ready for you.`
        : "No new leads yet. When someone on a connected account wants to buy, they’ll appear under Leads.";
    },
  ],
  [
    /price|cost|pay|plan|free|card/i,
    (ws) => `You get ${showPosts(ws.freePosts)} free and you don’t need a card. You have ${freePostsLeft(ws)} left. Plans will be shown here before you pay for anything.`,
  ],
  [
    /hour|time|day|when.*work/i,
    (ws) => `Your social media manager works ${showClock(ws.social.hours.start)} to ${showClock(ws.social.hours.end)}. You can change that under Staff.`,
  ],
  [/pause|stop/i, () => "Open Staff and choose Pause. Nothing new is made or sent until you start it again."],
  [/connect|instagram|facebook|tiktok|account/i, () => "Open Staff to connect Instagram, Facebook or TikTok. You sign in on their own page, so we never see your password."],
  [/sales|follow.?up|meeting/i, () => "The sales manager is coming next. It will follow up your leads and book meetings. You can join the waiting list under Staff."],
  [/human|person|someone|help/i, () => "I can’t pass messages to a person yet. That comes with the next update."],
];

/** What to offer first when the staff can write. */
export const ASK_FIRST = ["Make a new post", "What’s ready for me?", "Do I have any leads?"];
export const ASK_IDEAS = ["What’s ready for me?", "Will you post without me?", "Do I have any leads?", "How do I pause?"];

export function answer(ws: Workspace, text: string, now: Date) {
  const found = TOPICS.find(([about]) => about.test(text));
  return found
    ? found[1](ws, now)
    : "I can’t answer that yet. Try asking about your posts, leads, working hours, accounts or plan, or ask for a person.";
}
