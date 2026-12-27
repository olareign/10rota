import { z } from "zod";
import type { Action } from "./rules";
import type { Kind } from "./schema";

/* What the admin side can ask for and gets back. It shows how the product is used, never the words of a post, a lead or
   a chat. */

export const ADMIN_PAGE = 20;
export const BUSINESS_FILTERS = {
  all: "All businesses",
  new: "Joined this week",
  waiting: "On the waiting list",
  used_up: "Free posts used up",
  unconfirmed: "Email not confirmed",
  halfway: "Stopped halfway",
  emails: "Email didn’t go out",
  password: "Forgot password",
  stopped: "Stopped",
  removed: "Removed",
} as const;
export type BusinessFilter = keyof typeof BUSINESS_FILTERS;
export const BUSINESS_SORTS = { newest: "Newest first", oldest: "Oldest first", name: "By name", seen: "Last here" } as const;

const page = z.coerce.number().int().min(1).max(10_000).default(1);
const search = z.string().trim().max(100).default("");
export const businessQuery = z.object({
  search,
  page,
  filter: z.enum(Object.keys(BUSINESS_FILTERS) as [BusinessFilter]).default("all"),
  sort: z.enum(Object.keys(BUSINESS_SORTS) as [keyof typeof BUSINESS_SORTS]).default("newest"),
});
export const historyQuery = z.object({ search, page });

const freePosts = z.coerce.number("Enter a number").int("Use a whole number").min(0, "Use 0 or more").max(100, "Keep it to 100 or fewer");
export const settingsSchema = z.object({
  /** At least one, because the site promises people can try before they pay. */
  freePosts: freePosts.min(1, "Give at least 1"),
  signUpsOpen: z.boolean(),
});
export type Settings = z.infer<typeof settingsSchema>;

/** How good the writing is, and about what one post costs. The model behind each name is chosen in the server. */
export const QUALITIES = ["best", "balanced", "lowest"] as const;
export type Quality = (typeof QUALITIES)[number];
export const QUALITY: Record<Quality, { name: string; line: string; cost: string }> = {
  best: { name: "Best", line: "Most natural words", cost: "About 3.5¢ a post" },
  balanced: { name: "Balanced", line: "Good and quicker", cost: "About 2¢ a post" },
  lowest: { name: "Lowest cost", line: "Simple words", cost: "About 0.1¢ a post" },
};
export const writingSchema = z.object({
  on: z.boolean(),
  quality: z.enum(QUALITIES, "Choose one"),
  /** Dollars. Reaching it stops the writing and nothing else. */
  monthly: z.preprocess((v) => (typeof v === "string" ? v.replace(/[$,\s]/g, "") : v), z.coerce.number("Enter an amount like 20").min(1, "Use $1 or more").max(1000, "Keep it to $1,000 or less")),
  asksADay: z.coerce.number("Enter a number").int("Use a whole number").min(1, "Use 1 or more").max(200, "Keep it to 200 or fewer"),
});
export type Writing = z.infer<typeof writingSchema>;
export const WRITING_SORTS = { spent: "Most spent", posts: "Most posts", name: "By name" } as const;
export const writingQuery = z.object({ search, page, sort: z.enum(Object.keys(WRITING_SORTS) as [keyof typeof WRITING_SORTS]).default("spent") });
/** "on" is the only one where the staff can write. */
export type WritingState = "on" | "off" | "no_key" | "limit";
export type WritingRow = { id: string; name: string; posts: number; changes: number; asks: number; spent: number };
/** Money here is in millionths of a dollar, because one post costs a few cents. */
export type WritingReport = { settings: Writing; state: WritingState; spent: number; posts: number; changes: number; businesses: number; failed: number; lastProblem: { at: string; text: string } | null; list: Page<WritingRow> };
export const showSpent = (millionths: number) => (millionths > 0 && millionths < 10_000 ? "Under 1¢" : `$${(millionths / 1_000_000).toFixed(2)}`);

export const adminActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("free_posts"), value: freePosts }),
  z.object({ type: z.literal("stop") }),
  z.object({ type: z.literal("open") }),
  z.object({ type: z.literal("contacted") }),
  z.object({ type: z.literal("password_link") }),
  z.object({ type: z.literal("confirm_email") }),
  z.object({ type: z.literal("remove") }),
]);
export type AdminAction = z.infer<typeof adminActionSchema>;

/** What an owner did, in the admin's words. "" is left out of the list: too small to matter, or too private. */
export const DID: Record<Action["type"], string> = {
  "post.edit": "Changed the words of a post",
  "post.approve": "Approved a post",
  "post.recall": "Took a post back",
  "post.another": "Asked for another post",
  "post.back": "Put a post back how it was",
  "post.skip": "Skipped a post",
  "post.retry": "Tried a post again",
  "post.posted": "Marked a post as posted",
  "lead.move": "Moved a lead",
  "lead.reply": "Replied to a lead",
  "staff.pause": "Paused or started their staff",
  "staff.hours": "Changed working hours",
  "staff.look": "Chose a face for their staff",
  "business.intro": "Introduced their business",
  "business.about": "Wrote about their business",
  website: "Saved their website",
  "facts.add": "Added facts about their business",
  "facts.remove": "Removed a fact",
  voice: "Chose how they sound",
  tags: "Changed their hashtags",
  "account.set": "Connected or disconnected an account",
  "sales.wait": "Joined the waiting list for the sales manager",
  "tour.seen": "",
  ask: "",
};

/** What earlier versions wrote, still shown in words. */
export const DID_BEFORE: Record<string, string> = { "business.sells": "Said what they sell" };
/** What the staff wrote, and what was done with photos. */
export const DID_ALSO: Record<string, string> = {
  "write.change": "Asked their staff to change a post",
  "write.next": "Their staff wrote the next post",
  "write.post": "Asked their staff for a post",
  "write.chat": "",
  "write.site": "Had their website read",
  "photo.add": "Added a photo",
  "photo.remove": "Removed a photo",
};

export const EMAIL_NAME = { code: "Code to confirm their email", reset: "Link to choose a new password", password_changed: "Notice that their password changed", email_changed: "Notice that their email changed", writing_limit: "Warning about the writing limit" } as const;
export type EmailKind = keyof typeof EMAIL_NAME;
export type EmailRow = { at: string; kind: EmailKind; status: "sending" | "sent" | "failed" };

export type Page<T> = { items: T[]; total: number; page: number; pageSize: number; totalPages: number };
export type BusinessRow = {
  id: string;
  name: string;
  kind: Kind;
  person: string;
  email: string;
  confirmed: boolean;
  /** Has said what the business is and what it wants. */
  introduced: boolean;
  joined: string;
  seen: string;
  stopped: boolean;
  removed: boolean;
  freePosts: number;
  approved: number;
  posts: number;
  leads: number;
  waitingSince: string | null;
  contacted: boolean;
  forgotPassword: boolean;
};
export type HistoryRow = { id: string; at: string; who: string; business: string | null; text: string };
export type BusinessDetail = BusinessRow & { activity: { at: string; text: string }[]; history: HistoryRow[]; emails: EmailRow[] };
export type Overview = {
  businesses: number;
  thisWeek: number;
  hereThisWeek: number;
  approved: number;
  samplesToday: number;
  emailsOn: boolean;
  writing: WritingState;
  attention: { unwritten: number; waiting: number; password: number; used_up: number; emails: number };
};
