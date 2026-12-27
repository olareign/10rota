import { z } from "zod";

/* Everything the server needs from outside. It refuses to start when something is missing or unsafe. */

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().default(3220),
    DATABASE_URL: z.string().startsWith("postgres"),
    WEB_KEY: z.string().min(32, "Use at least 32 random characters"),
    WEB_URL: z.url(),
    /** Only tests may switch the limits off. */
    RATE_LIMITS: z.enum(["on", "off"]).default("on"),
    /** Adding the key switches emails on. Without it nobody is asked to confirm an email, and admins hand out password links. */
    RESEND_API_KEY: z.string().min(1).optional(),
    RESEND_FROM: z.string().regex(/^.+ <[^@\s]+@[^@\s]+>$/, "Write it like: 10rota <hello@example.com>").optional(),
    /** Only tests may send somewhere else. */
    RESEND_URL: z.url().default("https://api.resend.com"),
    /** Adding the key lets the staff write. Without it, posts come from our ready-made ideas. */
    ANTHROPIC_API_KEY: z.string().min(1).optional(),
    /** Only tests may ask somewhere else. */
    ANTHROPIC_URL: z.url().default("https://api.anthropic.com"),
    /** Adding both of a platform's keys lets owners connect it. Without them it says "opens soon". */
    INSTAGRAM_ID: z.string().min(1).optional(),
    INSTAGRAM_SECRET: z.string().min(1).optional(),
    FACEBOOK_ID: z.string().min(1).optional(),
    FACEBOOK_SECRET: z.string().min(1).optional(),
    TIKTOK_KEY: z.string().min(1).optional(),
    TIKTOK_SECRET: z.string().min(1).optional(),
    /** Locks what the platforms give us. Changing it signs every connected account out. */
    TOKENS_KEY: z.string().regex(/^[0-9a-f]{64}$/i, "Use 64 characters from: openssl rand -hex 32").optional(),
    /** Seconds between looks for posts that are due. Only tests may switch it off with 0. */
    SEND_EVERY: z.coerce.number().int().min(0).max(300).default(15),
    /** Only tests may talk to pretend platforms. */
    PLATFORMS_URL: z.url().optional(),
  })
  .refine((c) => !c.RESEND_API_KEY || c.RESEND_FROM, { path: ["RESEND_FROM"], message: "Needed to send email" })
  .refine((c) => c.NODE_ENV !== "production" || c.RESEND_URL === "https://api.resend.com", { path: ["RESEND_URL"], message: "Leave it out in production" })
  .refine((c) => c.NODE_ENV !== "production" || c.ANTHROPIC_URL === "https://api.anthropic.com", { path: ["ANTHROPIC_URL"], message: "Leave it out in production" })
  .refine((c) => !c.INSTAGRAM_ID === !c.INSTAGRAM_SECRET, { path: ["INSTAGRAM_SECRET"], message: "Set both Instagram keys, or neither" })
  .refine((c) => !c.FACEBOOK_ID === !c.FACEBOOK_SECRET, { path: ["FACEBOOK_SECRET"], message: "Set both Facebook keys, or neither" })
  .refine((c) => !c.TIKTOK_KEY === !c.TIKTOK_SECRET, { path: ["TIKTOK_SECRET"], message: "Set both TikTok keys, or neither" })
  .refine((c) => c.TOKENS_KEY || !(c.INSTAGRAM_ID || c.FACEBOOK_ID || c.TIKTOK_KEY), { path: ["TOKENS_KEY"], message: "Needed to connect accounts" })
  .refine((c) => c.NODE_ENV !== "production" || !c.PLATFORMS_URL, { path: ["PLATFORMS_URL"], message: "Leave it out in production" })
  .refine((c) => c.NODE_ENV !== "production" || c.SEND_EVERY > 0, { path: ["SEND_EVERY"], message: "Posts must go out in production" })
  .refine((c) => c.NODE_ENV !== "production" || c.RATE_LIMITS === "on", { path: ["RATE_LIMITS"], message: "Limits must stay on in production" });
export type Config = z.infer<typeof schema>;
export const CONFIG = Symbol("config");

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const found = schema.safeParse(env);
  // Names only. The values can be secrets.
  if (!found.success) throw new Error(`The server can’t start. Check ${found.error.issues.map((i) => `${i.path.join(".")} (${i.message})`).join(", ")}`);
  return found.data;
}
