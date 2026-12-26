import { Body, Controller, Get, HttpCode, Inject, Injectable, Post, Req } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { hash as hashPassword, verify } from "@node-rs/argon2";
import { TERMS_VERSION, demoWorkspace, forgotSchema, newPasswordSchema, newWorkspace, signInSchema, signUpSchema } from "@10rota/shared";
import type { Request } from "express";
import { randomBytes } from "node:crypto";
import { Db, type Tx } from "./db";
import { For, Me, No, hash, read, type Person } from "./http";
import { create } from "./store";

const DAY = 24;
const SIGNED_IN_FOR = 30 * DAY;
const SAMPLE_FOR = DAY;
const LINK_FOR = DAY;
const TRIES = 5;
const MINUTE = 60_000;
const newToken = () => randomBytes(32).toString("base64url");
const bearer = (req: Request) => hash(req.get("authorization")?.replace(/^Bearer /, "") ?? "");

/** A one-use link for choosing a password. An older link for the same person stops working. */
export async function passwordLink(tx: Tx, userId: string, webUrl: string) {
  const token = newToken();
  await tx.query("delete from password_links where user_id = $1", [userId]);
  await tx.query("insert into password_links (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(hours => $3))", [hash(token), userId, LINK_FOR]);
  // After the #, so the browser never sends it to a server or writes it in a log.
  return `${webUrl}/new-password#${token}`;
}

@Injectable()
export class Auth {
  /** Checked when an email isn't known, so the answer takes as long as it does for a real one. */
  private readonly nobody = hashPassword("nobody has this password");
  constructor(@Inject(Db) private readonly db: Db) {}

  private async signedIn(tx: Tx, userId: string, hours: number) {
    const token = newToken();
    await tx.query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(hours => $3))", [hash(token), userId, hours]);
    return token;
  }

  async signUp(input: unknown) {
    const { name, kind, email, password } = read(signUpSchema, input);
    const secret = await hashPassword(password);
    try {
      return await this.db.system(async (tx) => {
        const settings = (await tx.query<{ free_posts: number; sign_ups_open: boolean }>("select * from settings")).rows[0]!;
        if (!settings.sign_ups_open) throw new No(403, "We’re not taking new businesses right now. You can still try the sample shop.");
        const id = await create(tx, newWorkspace({ name, kind }, new Date(), settings.free_posts));
        const user = await tx.query<{ id: string }>(
          "insert into users (role, business_id, email, password_hash, terms_version, terms_at) values ('owner', $1, $2, $3, $4, now()) returning id",
          [id, email, secret, TERMS_VERSION],
        );
        return { token: await this.signedIn(tx, user.rows[0]!.id, SIGNED_IN_FOR), role: "owner" as const };
      });
    } catch (e) {
      if (e instanceof Error && "code" in e && e.code === "23505") throw new No(409, "This email already has an account. Sign in instead.", "email");
      throw e;
    }
  }

  async signIn(input: unknown) {
    const { email, password } = read(signInSchema, input);
    // The count of wrong tries has to be kept, so a refusal is returned from the transaction, not thrown inside it.
    const done = await this.db.system(async (tx) => {
      const { rows } = await tx.query<{ id: string; role: Person["role"]; password_hash: string | null; wrong_tries: number; locked: boolean }>(
        "select id, role, password_hash, wrong_tries, coalesce(locked_until > now(), false) as locked from users where email = $1 and removed_at is null for update",
        [email],
      );
      const user = rows[0];
      if (user?.locked) return new No(429, "Too many wrong tries. Wait 15 minutes, then try again.");
      const right = await verify(user?.password_hash ?? (await this.nobody), password);
      if (!user?.password_hash || !right) {
        if (user) {
          const tries = user.wrong_tries + 1;
          await tx.query("update users set wrong_tries = $2, locked_until = case when $3 then now() + interval '15 minutes' end where id = $1", [user.id, tries % TRIES, tries >= TRIES]);
        }
        return new No(401, "That email and password don’t match.");
      }
      await tx.query("update users set wrong_tries = 0, locked_until = null, forgot_at = null where id = $1", [user.id]);
      await tx.query("delete from sessions where user_id = $1 and expires_at < now()", [user.id]);
      return { token: await this.signedIn(tx, user.id, SIGNED_IN_FOR), role: user.role };
    });
    if (done instanceof No) throw done;
    return done;
  }

  /** Each visitor gets their own copy of the sample, cleared after a day. Real accounts are never touched. */
  async sample() {
    return this.db.system(async (tx) => {
      await tx.query("delete from businesses where id in (select id from businesses where demo and expires_at < now() order by expires_at limit 50 for update skip locked)");
      const id = await create(tx, demoWorkspace(new Date()), SAMPLE_FOR);
      const user = await tx.query<{ id: string }>("insert into users (role, business_id) values ('owner', $1) returning id", [id]);
      return { token: await this.signedIn(tx, user.rows[0]!.id, SAMPLE_FOR), role: "owner" as const };
    });
  }

  async forgot(input: unknown) {
    const { email } = read(forgotSchema, input);
    await this.db.pool.query("update users set forgot_at = coalesce(forgot_at, now()) where email = $1 and removed_at is null", [email]);
  }

  async newPassword(input: unknown) {
    const { token, password } = read(newPasswordSchema, input);
    const secret = await hashPassword(password);
    await this.db.system(async (tx) => {
      const { rows } = await tx.query<{ user_id: string }>(
        "update password_links set used_at = now() where token_hash = $1 and used_at is null and expires_at > now() returning user_id",
        [hash(token)],
      );
      if (!rows[0]) throw new No(410, "This link has been used or has run out. Ask for a new one.");
      await tx.query("update users set password_hash = $2, wrong_tries = 0, locked_until = null, forgot_at = null where id = $1", [rows[0].user_id, secret]);
      await tx.query("delete from sessions where user_id = $1", [rows[0].user_id]);
    });
  }

  async signOut(token: Buffer) {
    await this.db.pool.query("delete from sessions where token_hash = $1", [token]);
  }
}

@Controller("auth")
export class AuthController {
  constructor(@Inject(Auth) private readonly auth: Auth) {}

  @For("public")
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  @Post("sign-up")
  signUp(@Body() body: unknown) {
    return this.auth.signUp(body);
  }

  @For("public")
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  @HttpCode(200)
  @Post("sign-in")
  signIn(@Body() body: unknown) {
    return this.auth.signIn(body);
  }

  @For("public")
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  @Post("sample")
  sample() {
    return this.auth.sample();
  }

  /** Says the same thing whether or not the email has an account. */
  @For("public")
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  @HttpCode(204)
  @Post("forgot")
  forgot(@Body() body: unknown) {
    return this.auth.forgot(body);
  }

  @For("public")
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  @HttpCode(204)
  @Post("new-password")
  newPassword(@Body() body: unknown) {
    return this.auth.newPassword(body);
  }

  @For("signed-in")
  @HttpCode(204)
  @Post("sign-out")
  signOut(@Req() req: Request) {
    return this.auth.signOut(bearer(req));
  }

  @For("signed-in")
  @Get("me")
  me(@Me() me: Person) {
    return { role: me.role, email: me.email };
  }
}
