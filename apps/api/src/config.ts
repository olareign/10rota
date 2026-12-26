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
  })
  .refine((c) => c.NODE_ENV !== "production" || c.RATE_LIMITS === "on", { path: ["RATE_LIMITS"], message: "Limits must stay on in production" });
export type Config = z.infer<typeof schema>;
export const CONFIG = Symbol("config");

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const found = schema.safeParse(env);
  // Names only. The values can be secrets.
  if (!found.success) throw new Error(`The server can’t start. Check ${found.error.issues.map((i) => `${i.path.join(".")} (${i.message})`).join(", ")}`);
  return found.data;
}
