import { z } from "zod";

/* The one place that says what Tenrota's records look like. The screens, the saved copy and the server all use these. */

export const PLATFORMS = ["instagram", "facebook", "tiktok"] as const;
export const PLATFORM_NAME: Record<Platform, string> = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok" };
export type Platform = (typeof PLATFORMS)[number];

export const KINDS = ["furniture", "fashion", "food", "beauty", "services"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_NAME: Record<Kind, string> = {
  furniture: "Furniture and interiors",
  fashion: "Fashion",
  food: "Food and drinks",
  beauty: "Beauty and hair",
  services: "Something else",
};

export const POST_STATUSES = ["review", "approved", "sent", "published", "failed", "skipped"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];
export const LEAD_STATUSES = ["new", "contacted", "won", "lost", "not_a_lead"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** Posts a new business gets before it is asked to choose a plan. Pricing is still open, so this lives in one place. */
export const FREE_POSTS = 3;
export const CAPTION_MAX = 2200;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time");
const when = z.iso.datetime();

export const signUpSchema = z.object({
  name: z.string().trim().min(2, "Enter your business name").max(120, "Keep the name under 120 characters"),
  kind: z.enum(KINDS, "Choose what you do"),
  email: z.string().trim().max(254, "That email is too long").pipe(z.email("Enter an email like ada@example.com")),
  password: z.string().min(10, "Use at least 10 characters").max(128, "Keep it under 128 characters"),
  agree: z.literal(true, "Tick the box to agree to the terms"),
});
export type SignUp = z.infer<typeof signUpSchema>;

export const hoursSchema = z
  .object({
    days: z.array(z.number().int().min(0).max(6)).min(1, "Choose at least one day"),
    start: time,
    end: time,
  })
  .refine((h) => h.end > h.start, { path: ["end"], message: "The end must be after the start" });
export type Hours = z.infer<typeof hoursSchema>;

export const sellsSchema = z.string().trim().min(3, "Say a little about what you sell").max(400, "Keep it under 400 characters");
export const captionSchema = z
  .string()
  .trim()
  .min(1, "Write something before you save")
  .max(CAPTION_MAX, `Keep it under ${CAPTION_MAX.toLocaleString("en")} characters`);

export const replySchema = z.string().trim().min(1, "Write a reply first").max(1000, "Keep it under 1,000 characters");

export const postSchema = z.object({
  id: z.string(),
  topic: z.string(),
  caption: z.string(),
  image: z.string(),
  imageAlt: z.string(),
  platforms: z.array(z.enum(PLATFORMS)).min(1),
  status: z.enum(POST_STATUSES),
  goesOut: when,
  why: z.string(),
  /** Goes up with every change, so an approval always covers the exact words the owner saw. */
  version: z.number().int().positive(),
  approvedVersion: z.number().int().positive().nullable(),
  problem: z.string().nullable(),
  history: z.array(z.object({ at: when, text: z.string() })),
});
export type Post = z.infer<typeof postSchema>;

export const leadSchema = z.object({
  id: z.string(),
  name: z.string(),
  platform: z.enum(PLATFORMS),
  product: z.string(),
  why: z.string(),
  reply: z.string(),
  status: z.enum(LEAD_STATUSES),
  at: when,
  /** When the platform stops allowing a reply. */
  replyBy: when,
  talk: z.array(z.object({ from: z.enum(["them", "you"]), text: z.string(), at: when })).min(1),
});
export type Lead = z.infer<typeof leadSchema>;

export const ACCOUNT_STATUSES = ["off", "on", "expired"] as const;

export const workspaceSchema = z.object({
  v: z.literal(1),
  demo: z.boolean(),
  business: z.object({ name: z.string(), kind: z.enum(KINDS), sells: z.string() }),
  social: z.object({ hours: hoursSchema, hoursSet: z.boolean(), paused: z.boolean() }),
  accounts: z.record(z.enum(PLATFORMS), z.enum(ACCOUNT_STATUSES)),
  salesWaiting: z.boolean(),
  tourSeen: z.boolean(),
  posts: z.array(postSchema),
  leads: z.array(leadSchema),
  chat: z.array(z.object({ id: z.string(), from: z.enum(["you", "tenrota"]), text: z.string() })),
});
export type Workspace = z.infer<typeof workspaceSchema>;
