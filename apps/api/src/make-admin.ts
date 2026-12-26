import { forgotSchema } from "@10rota/shared";
import { passwordLink } from "./auth";
import { readConfig } from "./config";
import { Db } from "./db";

/* Adds an admin and prints a one-use link where they choose their own password. Run it again for a new link. */
const { email } = forgotSchema.parse({ email: process.argv[2] ?? "" });
const config = readConfig();
const db = new Db(config);
const link = await db.system(async (tx) => {
  const found = await tx.query<{ id: string; role: string }>("select id, role from users where email = $1 and removed_at is null for update", [email]);
  if (found.rows[0]?.role === "owner") throw new Error("That email already belongs to a business. Use another one for the admin.");
  const id = found.rows[0]?.id ?? (await tx.query<{ id: string }>("insert into users (role, email) values ('admin', $1) returning id", [email])).rows[0]!.id;
  return passwordLink(tx, id, config.WEB_URL);
});
await db.onApplicationShutdown();
console.log(`Open this within 24 hours to choose a password:\n${link}`);
