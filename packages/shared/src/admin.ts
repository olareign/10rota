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
  "account.set": "Connected or disconnected an account",
  "sales.wait": "Joined the waiting list for the sales manager",
  "tour.seen": "",
  ask: "",
};

/** What earlier versions wrote, still shown in words. */
export const DID_BEFORE: Record<string, string> = { "business.sells": "Said what they sell" };

export const EMAIL_NAME = { code: "Code to confirm their email", reset: "Link to choose a new password", password_changed: "Notice that their password changed", email_changed: "Notice that their email changed" } as const;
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
  attention: { waiting: number; password: number; used_up: number; emails: number };
};
