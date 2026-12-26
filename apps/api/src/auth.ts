import { Body, Controller, Get, HttpCode, Inject, Injectable, Post, Req, Res } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { hash as hashPassword, verify } from "@node-rs/argon2";
import {
  PHOTO_MAX,
  TERMS_VERSION,
  changeEmailSchema,
  changePasswordSchema,
  codeSchema,
  demoWorkspace,
  forgotSchema,
  newPasswordSchema,
  newWorkspace,
  photoSchema,
  profileSchema,
  signInSchema,
  signUpSchema,
  type Me as MyDetails,
} from "@10rota/shared";
import type { Request, Response } from "express";
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { CONFIG, type Config } from "./config";
import { Db, type Tx } from "./db";
import { For, Me, No, hash, read, type Person } from "./http";
import { codeLetter, emailChangedLetter, passwordChangedLetter, resetLetter } from "./letters";
import { Mail } from "./mail";
import { create } from "./store";

const DAY = 24;
const SIGNED_IN_FOR = 30 * DAY;
const SAMPLE_FOR = DAY;
const LINK_FOR = DAY;
const RESET_FOR = 1;
const TRIES = 5;
/** Emails of one kind to one person in an hour. */
const HOURLY = 5;
const MINUTE = 60_000;
const newToken = () => randomBytes(32).toString("base64url");
const bearer = (req: Request) => hash(req.get("authorization")?.replace(/^Bearer /, "") ?? "");

/** A one-use link for choosing a password. An older link for the same person stops working. */
export async function passwordLink(tx: Tx, userId: string, webUrl: string, emailed = false) {
  const token = newToken();
  await tx.query("delete from password_links where user_id = $1", [userId]);
  await tx.query("insert into password_links (token_hash, user_id, expires_at, emailed) values ($1, $2, now() + make_interval(hours => $3), $4)", [hash(token), userId, emailed ? RESET_FOR : LINK_FOR, emailed]);
  // After the #, so the browser never sends it to a server or writes it in a log.
  return `${webUrl}/new-password#${token}`;
}

type Known = { id: string; role: Person["role"]; name: string; password_hash: string | null; wrong_tries: number; locked: boolean };
const KNOWN = "select id, role, name, password_hash, wrong_tries, coalesce(locked_until > now(), false) as locked from users";

/** What a person may know about themselves. */
export const meOf = ({ role, email, name, photo, confirmed, confirming }: Person): MyDetails => ({ role, email, name, photo, confirmed, confirming });

const enough = async (tx: Tx, userId: string, kind: "code" | "reset") =>
  (await tx.query<{ n: number }>("select count(*)::int as n from emails where user_id = $1 and kind = $2 and at > now() - interval '1 hour'", [userId, kind])).rows[0]!.n >= HOURLY;
const taken = (e: unknown) => e instanceof Error && "code" in e && e.code === "23505";

/** A fresh code for this address. The one before it stops working. null when one has only just gone out. */
async function newCode(tx: Tx, userId: string, email: string) {
  // One at a time for each person, so two taps can't send two codes where only the second works.
  await tx.query("select from users where id = $1 for update", [userId]);
  const last = await tx.query("select from email_codes where user_id = $1 and email = $2 and sent_at > now() - interval '45 seconds' and tries < $3", [userId, email, TRIES]);
  if (last.rowCount || (await enough(tx, userId, "code"))) return null;
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  await tx.query(
    `insert into email_codes (user_id, email, code_hash, expires_at) values ($1, $2, $3, now() + interval '15 minutes')
     on conflict (user_id) do update set email = excluded.email, code_hash = excluded.code_hash, expires_at = excluded.expires_at, tries = 0, sent_at = now()`,
    [userId, email, hash(`${userId}:${code}`)],
  );
  return code;
}

@Injectable()
export class Auth {
  /** Checked when an email isn't known, so the answer takes as long as it does for a real one. */
  private readonly nobody = hashPassword("nobody has this password");
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(Mail) private readonly mail: Mail,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  private async signedIn(tx: Tx, userId: string, hours: number) {
    const token = newToken();
    await tx.query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(hours => $3))", [hash(token), userId, hours]);
    return token;
  }

  async signUp(input: unknown) {
    const { person, name, email, password } = read(signUpSchema, input);
    const secret = await hashPassword(password);
    try {
      const made = await this.db.system(async (tx) => {
        const settings = (await tx.query<{ free_posts: number; sign_ups_open: boolean }>("select * from settings")).rows[0]!;
        if (!settings.sign_ups_open) throw new No(403, "We’re not taking new businesses right now. You can still try the sample shop.");
        const id = await create(tx, newWorkspace({ name }, new Date(), settings.free_posts));
        const user = await tx.query<{ id: string }>(
          "insert into users (role, business_id, email, password_hash, terms_version, terms_at, name) values ('owner', $1, $2, $3, $4, now(), $5) returning id",
          [id, email, secret, TERMS_VERSION, person],
        );
        const userId = user.rows[0]!.id;
        return { userId, token: await this.signedIn(tx, userId, SIGNED_IN_FOR), code: this.mail.on ? await newCode(tx, userId, email) : null };
      });
      // Joining has already worked. The next screen says so if the email didn't go.
      const emailed = made.code ? await this.mail.send(made.userId, email, "code", codeLetter(this.config.WEB_URL, person, made.code, false)) : "off";
      return { token: made.token, role: "owner" as const, emailed };
    } catch (e) {
      if (taken(e)) throw new No(409, "This email already has an account. Sign in instead.", "email");
      throw e;
    }
  }

  async signIn(input: unknown) {
    const { email, password } = read(signInSchema, input);
    const done = await this.db.system(async (tx) => {
      const { rows } = await tx.query<Known>(`${KNOWN} where email = $1 and removed_at is null for update`, [email]);
      const no = await this.check(tx, rows[0], password, "That email and password don’t match.");
      if (no) return no;
      const user = rows[0]!;
      await tx.query("update users set forgot_at = null where id = $1", [user.id]);
      await tx.query("delete from sessions where user_id = $1 and expires_at < now()", [user.id]);
      // A password alone never opens the admin side: each new device needs a code too.
      const code = this.mail.on && user.role === "admin" ? await newCode(tx, user.id, email) : null;
      return { user, code, token: await this.signedIn(tx, user.id, SIGNED_IN_FOR) };
    });
    if (done instanceof No) throw done;
    if (done.code) await this.mail.send(done.user.id, email, "code", codeLetter(this.config.WEB_URL, done.user.name, done.code, true));
    return { token: done.token, role: done.user.role };
  }

  /** Checks a password and counts wrong tries. The count has to be kept, so a refusal is returned, not thrown inside the transaction. */
  private async check(tx: Tx, user: Known | undefined, password: string, words: string, field?: string) {
    if (user?.locked) return new No(429, "Too many wrong tries. Wait 15 minutes, then try again.");
    const right = await verify(user?.password_hash ?? (await this.nobody), password);
    if (user?.password_hash && right) {
      await tx.query("update users set wrong_tries = 0, locked_until = null where id = $1", [user.id]);
      return null;
    }
    if (user) {
      const tries = user.wrong_tries + 1;
      await tx.query("update users set wrong_tries = $2, locked_until = case when $3 then now() + interval '15 minutes' end where id = $1", [user.id, tries % TRIES, tries >= TRIES]);
    }
    return new No(field ? 400 : 401, words, field);
  }

  /** Sends a code to `to`, or to the address the last one went to. */
  async sendCode(userId: string, to?: string) {
    if (!this.mail.on) throw new No(409, "Emails are switched off right now.");
    const { code, email, user } = await this.db.system(async (tx) => {
      const { rows } = await tx.query<{ role: string; name: string; email: string | null; pending: string | null }>(
        "select u.role, u.name, u.email, c.email as pending from users u left join email_codes c on c.user_id = u.id where u.id = $1",
        [userId],
      );
      const user = rows[0]!;
      const email = to ?? user.pending ?? user.email;
      if (!email) throw new No(409, "The sample shop has no email.");
      return { user, email, code: await newCode(tx, userId, email) };
    });
    if (!code) throw new No(429, "We’ve just sent one. Look in your spam folder, or wait a little and try again.");
    const sent = await this.mail.send(userId, email, "code", codeLetter(this.config.WEB_URL, user.name, code, user.role === "admin"));
    if (sent === "failed") throw new No(502, "The email didn’t go out. Check the address, then try again.");
    return { email };
  }

  /** The right code proves the address is theirs. If it is a new one, it becomes the one they sign in with. */
  async confirm(me: Person, session: Buffer, input: unknown) {
    const { code } = read(codeSchema, input);
    let done;
    try {
      done = await this.db.system(async (tx) => {
        const { rows } = await tx.query<{ email: string; code_hash: Buffer; good: boolean }>("select email, code_hash, expires_at > now() and tries < $2 as good from email_codes where user_id = $1 for update", [me.id, TRIES]);
        const row = rows[0];
        if (!row?.good) return new No(410, "This code has run out. Send a new one.", "code");
        if (!timingSafeEqual(row.code_hash, hash(`${me.id}:${code}`))) {
          await tx.query("update email_codes set tries = tries + 1 where user_id = $1", [me.id]);
          return new No(400, "That’s not the code. Check the newest email.", "code");
        }
        const old = (await tx.query<{ email: string; verified: boolean }>("select email, verified_at is not null as verified from users where id = $1 for update", [me.id])).rows[0]!;
        const moved = old.email !== row.email;
        await tx.query("update users set email = $2, verified_at = case when $3 then now() else coalesce(verified_at, now()) end where id = $1", [me.id, row.email, moved]);
        await tx.query("update sessions set confirmed_at = now() where token_hash = $1", [session]);
        await tx.query("delete from email_codes where user_id = $1", [me.id]);
        if (moved) {
          await tx.query("delete from sessions where user_id = $1 and token_hash <> $2", [me.id, session]);
          await tx.query("delete from password_links where user_id = $1", [me.id]);
        }
        return { tell: moved && old.verified ? old.email : null, email: row.email };
      });
    } catch (e) {
      if (taken(e)) throw new No(409, "That email already has an account.", "email");
      throw e;
    }
    if (done instanceof No) throw done;
    if (done.tell) void this.mail.send(me.id, done.tell, "email_changed", emailChangedLetter(this.config.WEB_URL, me.name, done.email));
    return { email: done.email };
  }

  async changeEmail(me: Person, input: unknown) {
    const { email, password } = read(changeEmailSchema, input);
    this.notSample(me);
    if (email === me.email && me.confirmed) throw new No(400, "That’s already your email.", "email");
    // Someone who mistyped their address while joining can put it right. After that it takes the password.
    if (me.confirmed) await this.own(me, password);
    const other = await this.db.pool.query("select from users where email = $1 and removed_at is null and id <> $2", [email, me.id]);
    if (other.rowCount) throw new No(409, "That email already has an account.", "email");
    if (!this.mail.on) throw new No(409, "Emails are switched off right now, so we can’t check a new address.");
    return this.sendCode(me.id, email);
  }

  async changePassword(me: Person, session: Buffer, input: unknown) {
    const { old, password } = read(changePasswordSchema, input);
    this.notSample(me);
    await this.own(me, old, "old");
    const secret = await hashPassword(password);
    await this.db.system(async (tx) => {
      await tx.query("update users set password_hash = $2 where id = $1", [me.id, secret]);
      await tx.query("delete from password_links where user_id = $1", [me.id]);
      await tx.query("delete from sessions where user_id = $1 and token_hash <> $2", [me.id, session]);
    });
    void this.mail.send(me.id, me.email!, "password_changed", passwordChangedLetter(this.config.WEB_URL, me.name));
  }

  /** The person at the screen is the one who knows the password. */
  private async own(me: Person, password: string, field = "password") {
    const no = await this.db.system(async (tx) => {
      const { rows } = await tx.query<Known>(`${KNOWN} where id = $1 for update`, [me.id]);
      return this.check(tx, rows[0], password, "That’s not your password.", field);
    });
    if (no) throw no;
  }
  private notSample(me: Person) {
    if (!me.email) throw new No(409, "The sample shop has no email or password. Start free to have your own.");
  }

  async profile(me: Person, input: unknown) {
    const { name } = read(profileSchema, input);
    await this.db.pool.query("update users set name = $2 where id = $1", [me.id, name]);
  }

  /** Only ever shown back to the person who chose it. */
  async setPhoto(me: Person, input: unknown) {
    const { photo } = read(photoSchema, input);
    const bytes = photo ? Buffer.from(photo, "base64") : null;
    const jpeg = bytes && bytes.length <= PHOTO_MAX && bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    if (bytes && !jpeg) throw new No(400, "Choose another picture.", "photo");
    await this.db.pool.query("update users set photo = $2, photo_at = case when $2::bytea is null then null else now() end where id = $1", [me.id, bytes]);
  }
  async photo(me: Person) {
    const { rows } = await this.db.pool.query<{ photo: Buffer | null }>("select photo from users where id = $1", [me.id]);
    if (!rows[0]?.photo) throw new No(404, "There’s no picture yet.");
    return rows[0].photo;
  }

  async signOutOthers(me: Person, session: Buffer) {
    const { rowCount } = await this.db.pool.query("delete from sessions where user_id = $1 and token_hash <> $2", [me.id, session]);
    return { others: rowCount ?? 0 };
  }

  /** Each visitor gets their own copy of the sample, cleared after a day. Real accounts are never touched. */
  async sample() {
    return this.db.system(async (tx) => {
      await tx.query("delete from businesses where id in (select id from businesses where demo and expires_at < now() order by expires_at limit 50 for update skip locked)");
      const id = await create(tx, demoWorkspace(new Date()), SAMPLE_FOR);
      const user = await tx.query<{ id: string }>("insert into users (role, business_id, name) values ('owner', $1, 'Ada Obi') returning id", [id]);
      return { token: await this.signedIn(tx, user.rows[0]!.id, SAMPLE_FOR), role: "owner" as const };
    });
  }

  /** Answers before the work is done, so the wait doesn't tell a stranger which emails have accounts. */
  forgot(input: unknown) {
    const { email } = read(forgotSchema, input);
    this.reset(email).catch((e: unknown) => console.error("A password email could not be prepared:", e instanceof Error ? e.message : e));
  }
  private async reset(email: string) {
    const made = await this.db.system(async (tx) => {
      const { rows } = await tx.query<{ id: string; name: string }>("select id, name from users where email = $1 and removed_at is null for update", [email]);
      const user = rows[0];
      if (!user || (await enough(tx, user.id, "reset"))) return null;
      return { user, link: this.mail.on ? await passwordLink(tx, user.id, this.config.WEB_URL, true) : null };
    });
    if (!made) return;
    const sent = made.link ? await this.mail.send(made.user.id, email, "reset", resetLetter(this.config.WEB_URL, made.user.name, made.link)) : "off";
    // Nobody is left waiting for an email that isn't coming: an admin sees them and can send a link.
    if (sent !== "sent") await this.db.pool.query("update users set forgot_at = coalesce(forgot_at, now()) where id = $1", [made.user.id]);
  }

  async newPassword(input: unknown) {
    const { token, password } = read(newPasswordSchema, input);
    const secret = await hashPassword(password);
    const user = await this.db.system(async (tx) => {
      const { rows } = await tx.query<{ user_id: string; emailed: boolean }>(
        "update password_links set used_at = now() where token_hash = $1 and used_at is null and expires_at > now() returning user_id, emailed",
        [hash(token)],
      );
      if (!rows[0]) throw new No(410, "This link has been used or has run out. Ask for a new one.");
      const { user_id: id, emailed } = rows[0];
      // Opening a link from our email proves the address is theirs.
      const found = await tx.query<{ id: string; email: string; name: string }>(
        `update users set password_hash = $2, wrong_tries = 0, locked_until = null, forgot_at = null,
           verified_at = case when $3 then coalesce(verified_at, now()) else verified_at end where id = $1 returning id, email, name`,
        [id, secret, emailed],
      );
      await tx.query("delete from sessions where user_id = $1", [id]);
      await tx.query("delete from email_codes where user_id = $1", [id]);
      return found.rows[0]!;
    });
    void this.mail.send(user.id, user.email, "password_changed", passwordChangedLetter(this.config.WEB_URL, user.name));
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
    return meOf(me);
  }

  @For("signed-in")
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  @HttpCode(200)
  @Post("code")
  code(@Me() me: Person) {
    return this.auth.sendCode(me.id);
  }

  @For("signed-in")
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  @HttpCode(200)
  @Post("confirm")
  confirm(@Me() me: Person, @Req() req: Request, @Body() body: unknown) {
    return this.auth.confirm(me, bearer(req), body);
  }

  @For("signed-in")
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  @HttpCode(200)
  @Post("email")
  email(@Me() me: Person, @Body() body: unknown) {
    this.ready(me);
    return this.auth.changeEmail(me, body);
  }

  @For("signed-in")
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  @HttpCode(204)
  @Post("password")
  password(@Me() me: Person, @Req() req: Request, @Body() body: unknown) {
    this.ready(me);
    return this.auth.changePassword(me, bearer(req), body);
  }

  @For("signed-in")
  @HttpCode(204)
  @Post("profile")
  profile(@Me() me: Person, @Body() body: unknown) {
    this.ready(me);
    return this.auth.profile(me, body);
  }

  @For("signed-in")
  @Throttle({ default: { limit: 20, ttl: MINUTE } })
  @HttpCode(204)
  @Post("photo")
  setPhoto(@Me() me: Person, @Body() body: unknown) {
    this.ready(me);
    return this.auth.setPhoto(me, body);
  }

  @For("signed-in")
  @Get("photo")
  async photo(@Me() me: Person, @Res() res: Response) {
    res.type("image/jpeg").set("x-content-type-options", "nosniff").end(await this.auth.photo(me));
  }

  @For("signed-in")
  @HttpCode(200)
  @Post("sign-out-others")
  signOutOthers(@Me() me: Person, @Req() req: Request) {
    this.ready(me);
    return this.auth.signOutOthers(me, bearer(req));
  }

  /** An admin with only the password can do nothing until the code is in. */
  private ready(me: Person) {
    if (me.role === "admin" && !me.confirmed) throw new No(403, "Enter the code we emailed you first.", "code");
  }
}
