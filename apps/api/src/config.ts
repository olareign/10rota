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
  })
  .refine((c) => !c.RESEND_API_KEY || c.RESEND_FROM, { path: ["RESEND_FROM"], message: "Needed to send email" })
  .refine((c) => c.NODE_ENV !== "production" || c.RESEND_URL === "https://api.resend.com", { path: ["RESEND_URL"], message: "Leave it out in production" })
  .refine((c) => c.NODE_ENV !== "production" || c.ANTHROPIC_URL === "https://api.anthropic.com", { path: ["ANTHROPIC_URL"], message: "Leave it out in production" })
  .refine((c) => c.NODE_ENV !== "production" || c.RATE_LIMITS === "on", { path: ["RATE_LIMITS"], message: "Limits must stay on in production" });
export type Config = z.infer<typeof schema>;
export const CONFIG = Symbol("config");

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const found = schema.safeParse(env);
  // Names only. The values can be secrets.
  if (!found.success) throw new Error(`The server can’t start. Check ${found.error.issues.map((i) => `${i.path.join(".")} (${i.message})`).join(", ")}`);
  return found.data;
}
