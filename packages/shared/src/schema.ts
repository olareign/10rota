import { z } from "zod";

/* The one place that says what 10rota's records look like. The screens, the saved copy and the server all use these. */

export const PLATFORMS = ["instagram", "facebook", "tiktok"] as const;
export const PLATFORM_NAME: Record<Platform, string> = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok" };
export type Platform = (typeof PLATFORMS)[number];

export const KINDS = ["furniture", "fashion", "food", "beauty", "software", "services", "health", "education", "property", "events", "other"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_NAME: Record<Kind, string> = {
  furniture: "Furniture and interiors",
  fashion: "Fashion",
  food: "Food and drinks",
  beauty: "Beauty and hair",
  software: "Software and apps",
  services: "Professional services",
  health: "Health and fitness",
  education: "Education and training",
  property: "Property",
  events: "Events and media",
  other: "Something else",
};
/** An example of each kind talking about itself, shown in the empty box. */
export const KIND_EXAMPLE: Record<Kind, string> = {
  furniture: "We make sofas and chairs to order in Lagos, for families furnishing a new home.",
  fashion: "We make ready-to-wear dresses for women who want to look sharp at work.",
  food: "We cook fresh lunches and cater for offices and small parties.",
  beauty: "We do natural hair and braids, with evening bookings for busy people.",
  software: "We make an app that helps small teams hire the right person faster.",
  services: "We help small companies with their accounts and taxes.",
  health: "We run small fitness classes for people who are new to the gym.",
  education: "We teach young adults to code, online and at weekends.",
  property: "We help families find good homes to rent in Lekki and Ajah.",
  events: "We plan and film weddings and company events.",
  other: "We help people with… because…",
};

/** What a business wants its posts to do. It decides how each post ends. */
export const GOALS = ["sell", "bookings", "signups", "known"] as const;
export type Goal = (typeof GOALS)[number];
export const GOAL_NAME: Record<Goal, string> = {
  sell: "Sell products",
  bookings: "Get bookings or enquiries",
  signups: "Get people to sign up",
  known: "Get better known",
};

/** The faces a member of staff can have. Each brings a name, which the owner can change. */
export const LOOKS = ["woman-4", "woman-1", "woman-3", "woman-2", "man-1", "man-3", "man-4", "man-2"] as const;
export type Look = (typeof LOOKS)[number];
export const LOOK_NAME: Record<Look, string> = {
  "woman-4": "Amara",
  "woman-1": "Zara",
  "woman-3": "Grace",
  "woman-2": "Bisi",
  "man-1": "Kola",
  "man-3": "Ken",
  "man-4": "David",
  "man-2": "Femi",
};

export const POST_STATUSES = ["review", "approved", "sent", "published", "failed", "skipped"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];
export const LEAD_STATUSES = ["new", "contacted", "won", "lost", "not_a_lead"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** Free posts a new business starts with, until the admin chooses another number. */
export const FREE_POSTS = 3;
export const CAPTION_MAX = 2200;

/** How a business likes to sound. */
export const TONES = ["friendly", "professional", "playful", "straight"] as const;
export type Tone = (typeof TONES)[number];
export const TONE_NAME: Record<Tone, string> = { friendly: "Friendly", professional: "Professional", playful: "Playful", straight: "Straight to the point" };
export const FACTS_MAX = 30;
export const PHOTOS_MAX = 40;
/** Posts waiting to be checked at one time. More than this and nobody would read them. */
export const REVIEW_MAX = 20;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time");
const when = z.iso.datetime();

const email = z.string().trim().toLowerCase().max(254, "That email is too long").pipe(z.email("Enter an email like ada@example.com"));
const password = z.string().min(10, "Use at least 10 characters").max(128, "Keep it under 128 characters");
/** Goes up when the terms change, so we know which wording a person agreed to. 2: who does the writing. */
export const TERMS_VERSION = 3;

export const signInSchema = z.object({ email, password: z.string().min(1, "Enter your password").max(128, "Keep it under 128 characters") });
export const forgotSchema = z.object({ email });
export const newPasswordSchema = z.object({ token: z.string().min(20).max(100), password });

export const personNameSchema = z.string().trim().min(2, "Enter your name").max(80, "Keep your name under 80 characters");
export const businessNameSchema = z.string().trim().min(2, "Enter your business name").max(120, "Keep the name under 120 characters");
export const codeSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, "Enter the 6 numbers from the email") });
export const profileSchema = z.object({ name: personNameSchema });
export const changePasswordSchema = z.object({ old: z.string().min(1, "Enter the password you use now").max(128, "Keep it under 128 characters"), password });
/** The password is asked for only once the current address is confirmed. */
export const changeEmailSchema = z.object({ email, password: z.string().max(128, "Keep it under 128 characters").default("") });
/** A small square JPEG the browser has already cut and shrunk, as base64. null takes the picture away. */
export const PHOTO_MAX = 100_000;
export const photoSchema = z.object({ photo: z.base64("Choose another picture").max(Math.ceil(PHOTO_MAX / 3) * 4, "That picture is too big").nullable() });

/** A photo for posts, already made smaller by the browser. */
export const SHOT_MAX = 300_000;
export const shotSchema = z.object({ photo: z.base64("Choose another photo").min(1, "Choose a photo").max(Math.ceil(SHOT_MAX / 3) * 4, "That photo is too big") });

export const signUpSchema = z.object({
  person: personNameSchema,
  name: businessNameSchema,
  email,
  password,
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

export const introSchema = z.object({ name: businessNameSchema, kind: z.enum(KINDS, "Choose the closest one"), goal: z.enum(GOALS, "Choose one") });
export type Intro = z.infer<typeof introSchema>;
/** "dosinex.com" is what people type, so the https:// is added for them. */
export const websiteSchema = z
  .string()
  .trim()
  .max(200, "Keep it under 200 characters")
  .transform((w) => (w && !/^[a-z]+:/i.test(w) ? `https://${w}` : w))
  .refine((w) => w === "" || (URL.canParse(w) && /^https?:\/\/[^\s/]+\.[^\s/]+/i.test(w)), "Enter a website like dosinex.com");
export const aboutSchema = z.object({ about: z.string().trim().min(10, "Write a sentence about your business").max(600, "Keep it under 600 characters"), website: websiteSchema });
export const factSchema = z.string().trim().min(3, "Write the fact first").max(160, "Keep it under 160 characters");
export const voiceSchema = z.object({ tone: z.enum(TONES, "Choose one"), never: z.string().trim().max(200, "Keep it under 200 characters") });
export const staffNameSchema = z.string().trim().min(2, "Give them a name").max(30, "Keep the name under 30 characters");
export const captionSchema = z
  .string()
  .trim()
  .min(1, "Write something before you save")
  .max(CAPTION_MAX, `Keep it under ${CAPTION_MAX.toLocaleString("en")} characters`);

export const replySchema = z.string().trim().min(1, "Write a reply first").max(1000, "Keep it under 1,000 characters");

/** Everything about a post that writing can change, and that can be put back. */
const wordsSchema = z.object({
  topic: z.string(),
  caption: z.string(),
  image: z.string(),
  imageAlt: z.string(),
  why: z.string(),
  /** "ready" words come from our own set of ideas. "staff" words were written for this business. */
  by: z.enum(["ready", "staff"]).default("ready"),
  /** Something the post would be better with, that the owner hasn't told us. */
  left: z.object({ what: z.string(), why: z.string() }).nullable().default(null),
});
export type Words = z.infer<typeof wordsSchema>;

export const postSchema = wordsSchema.extend({
  id: z.string(),
  platforms: z.array(z.enum(PLATFORMS)).min(1),
  status: z.enum(POST_STATUSES),
  goesOut: when,
  /** Goes up with every change, so an approval always covers the exact words the owner saw. */
  version: z.number().int().positive(),
  approvedVersion: z.number().int().positive().nullable(),
  problem: z.string().nullable(),
  /** The newest change the owner asked for, kept until they approve, edit or put it back. */
  change: z.object({ note: z.string(), from: wordsSchema }).nullable().default(null),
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

/** "inbox" waits in TikTok for the owner's last tap. "unsure" means we lost the answer and a person has to look. */
export const SEND_STATUSES = ["waiting", "sending", "inbox", "sent", "failed", "unsure", "stopped"] as const;
export const SEND_WHYS = ["signed_out", "permission", "restricted", "picture", "words", "limit", "late", "down", "refused", "unsure"] as const;
export type SendWhy = (typeof SEND_WHYS)[number];
export const sendSchema = z.object({
  id: z.string(),
  post: z.string(),
  platform: z.enum(PLATFORMS),
  status: z.enum(SEND_STATUSES),
  due: when,
  /** When it last moved. */
  at: when.nullable(),
  link: z.string().nullable(),
  why: z.enum(SEND_WHYS).nullable(),
  /** The owner told us it is out. */
  mine: z.boolean(),
});
export type Send = z.infer<typeof sendSchema>;

export const workspaceSchema = z.object({
  v: z.literal(1),
  demo: z.boolean(),
  /** Goes up with every change, so an older answer that arrives late is ignored. */
  rev: z.number().int().min(0),
  /** True when an admin has stopped this account. Everything can be read and nothing can be changed. */
  stopped: z.boolean(),
  freePosts: z.number().int().min(0),
  /** `goal` is null until the owner has introduced the business. */
  business: z.object({ name: z.string(), kind: z.enum(KINDS), goal: z.enum(GOALS).nullable(), about: z.string(), website: z.string() }),
  social: z.object({
    hours: hoursSchema,
    hoursSet: z.boolean(),
    paused: z.boolean(),
    look: z.enum(LOOKS).default(LOOKS[0]),
    name: z.string().default(LOOK_NAME[LOOKS[0]]),
  }),
  accounts: z.record(z.enum(PLATFORMS), z.enum(ACCOUNT_STATUSES)),
  /** What each connected account is called there, like "@adahomes". */
  names: z.partialRecord(z.enum(PLATFORMS), z.string()).default({}),
  /** Platforms that can be connected and sent to right now. Worked out by the server, never saved. */
  open: z.array(z.enum(PLATFORMS)).default([]),
  sends: z.array(sendSchema).default([]),
  salesWaiting: z.boolean(),
  tourSeen: z.boolean(),
  /** What the staff may use when they write. */
  knows: z
    .object({ tone: z.enum(TONES).default("friendly"), never: z.string().default(""), facts: z.array(z.object({ id: z.string(), text: z.string() })).default([]),
      /** Hashtags for every new post, without "#". null until the owner chooses, and then the business name is used. */
      tags: z.array(z.string()).nullable().default(null),
    })
    .default({ tone: "friendly", never: "", facts: [], tags: null }),
  /** `about` says what is in the photo. Empty until someone has looked at it. */
  photos: z.array(z.object({ id: z.string(), src: z.string(), about: z.string() })).default([]),
  /** Whether the staff can write right now. Worked out by the server, never saved. */
  writing: z.boolean().default(false),
  posts: z.array(postSchema),
  leads: z.array(leadSchema),
  chat: z.array(z.object({ id: z.string(), from: z.enum(["you", "staff"]), text: z.string(), post: z.string().nullable().default(null), picks: z.array(z.string()).default([]) })),
});
export type Workspace = z.infer<typeof workspaceSchema>;

/** The signed-in person. `photo` changes with every new picture, so an old copy is never shown. */
export type Me = { role: "owner" | "admin"; email: string | null; name: string; photo: string | null; confirmed: boolean; confirming: string | null };
