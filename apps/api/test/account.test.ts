import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { server } from "./server";

let s: Awaited<ReturnType<typeof server>>;
beforeAll(async () => void (s = await server()));
afterAll(() => s?.stop());
const APPROVE = { type: "post.approve", id: "p1", version: 1 };
const PASSWORD = "a long password";
const me = async (token: string) => (await s.call("GET", "/auth/me", { token })).body;
const signIn = (email: string, password = PASSWORD) => s.call("POST", "/auth/sign-in", { body: { email, password } });
const later = (email: string) => s.db.pool.query("update email_codes set sent_at = now() - interval '2 minutes' where email = $1", [email]);
const wrong = (code: string) => (code === "123456" ? "654321" : "123456");

describe("confirming an email", () => {
  it("sends a code on joining, and nothing goes out in the business's name until it is entered", async () => {
    const { token, email } = await s.signUp("Waiting", undefined, false);
    expect(await me(token)).toMatchObject({ name: "Ada Obi", confirmed: false, confirming: email, photo: null });
    expect((await s.act(token, { type: "post.edit", id: "p2", caption: "I can still write" })).status).toBe(200);
    for (const a of [APPROVE, { type: "post.posted", id: "p1", platform: "instagram" }, { type: "lead.reply", id: "l1", text: "Hi" }])
      expect((await s.act(token, a)).body, a.type).toEqual({ error: "Confirm your email first.", field: "email" });
    expect((await s.confirm(token, await s.code(email))).status).toBe(200);
    expect(await me(token)).toMatchObject({ confirmed: true, confirming: null });
    expect((await s.act(token, APPROVE)).status).toBe(200);
  });

  it("stops a code after five wrong tries, even sent together, and after 15 minutes", async () => {
    const { token, email } = await s.signUp("Guesser", undefined, false);
    const code = await s.code(email);
    const tries = await Promise.all(Array.from({ length: 7 }, () => s.confirm(token, wrong(code))));
    expect(tries.map((r) => r.status).sort()).toEqual([400, 400, 400, 400, 400, 410, 410]);
    expect((await s.confirm(token, code)).status).toBe(410);
    expect((await s.call("POST", "/auth/code", { token })).status).toBe(200);
    const next = await s.code(email, 1);
    await s.db.pool.query("update email_codes set expires_at = now() where email = $1", [email]);
    expect((await s.confirm(token, next)).status).toBe(410);
  });

  it("sends one code when asked twice, and stops at five an hour", async () => {
    const { token, email } = await s.signUp("Impatient", undefined, false);
    await later(email);
    const both = await Promise.all([1, 2].map(() => s.call("POST", "/auth/code", { token })));
    expect(both.map((r) => r.status).sort()).toEqual([200, 429]);
    for (let i = 0; i < 5; i++) {
      await later(email);
      await s.call("POST", "/auth/code", { token });
    }
    expect(s.post.to(email)).toHaveLength(5);
  });

  it("never lets one person's code work for another, and keeps it out of the database", async () => {
    const a = await s.signUp("Code A", undefined, false);
    const b = await s.signUp("Code B", undefined, false);
    const code = await s.code(a.email);
    if (code !== (await s.code(b.email))) expect((await s.confirm(b.token, code)).status).toBe(400);
    const { rows } = await s.db.pool.query("select * from email_codes where email = $1", [a.email]);
    expect(JSON.stringify(rows[0])).not.toContain(code);
    expect((await s.call("POST", "/auth/confirm", { body: { code } })).status).toBe(401);
  });

  it("lets someone fix a mistyped address, which only counts once it is confirmed", async () => {
    const { token, email } = await s.signUp("Typo", undefined, false);
    const right = `${randomUUID()}@example.com`;
    expect((await s.call("POST", "/auth/email", { token, body: { email: right } })).status).toBe(200);
    expect(await me(token)).toMatchObject({ email, confirming: right, confirmed: false });
    await s.confirm(token, await s.code(right));
    expect(await me(token)).toMatchObject({ email: right, confirmed: true });
    expect((await signIn(right)).status).toBe(200);
    expect((await signIn(email)).status).toBe(401);
    expect(s.post.to(email)).toHaveLength(1);
  });
});

describe("sending", () => {
  it("keeps the new account when the email fails, says so, and shows the admin", async () => {
    const boss = await s.admin();
    s.post.box.answer = 500;
    const before = s.post.box.asked;
    const email = `${randomUUID()}@example.com`;
    const r = await s.call("POST", "/auth/sign-up", { body: { person: "Ada", name: "No Post", email, password: PASSWORD, agree: true } });
    expect(r).toMatchObject({ status: 201, body: { emailed: "failed" } });
    expect(s.post.box.asked - before).toBe(2);
    expect((await s.overview(boss.token)).attention.emails).toBe(1);
    const list = (await s.call("GET", "/admin/businesses?filter=emails", { token: boss.token })).body;
    expect(list.items.map((b: { name: string }) => b.name)).toEqual(["No Post"]);
    s.post.box.answer = 200;
    await later(email);
    expect((await s.call("POST", `/admin/businesses/${list.items[0].id}`, { token: boss.token, body: { type: "confirm_email" } })).status).toBe(200);
    expect((await s.overview(boss.token)).attention.emails).toBe(0);
    const one = (await s.call("GET", `/admin/businesses/${list.items[0].id}`, { token: boss.token })).body;
    expect(one.emails.map((e: { status: string }) => e.status)).toEqual(["sent", "failed"]);
    expect(JSON.stringify(one)).not.toContain(await s.code(email));
  });
  it("doesn't ask again after a clear no", async () => {
    s.post.box.answer = 422;
    const before = s.post.box.asked;
    await s.signUp("Refused Post", undefined, false);
    expect(s.post.box.asked - before).toBe(1);
    s.post.box.answer = 200;
  });
  it("writes names safely and in plain text too", async () => {
    const email = `${randomUUID()}@example.com`;
    await s.call("POST", "/auth/sign-up", { body: { person: "<b>Ada</b>", name: "Shop", email, password: PASSWORD, agree: true } });
    const sent = await s.post.next(email, /code/);
    expect(sent.html).not.toContain("<b>Ada");
    expect(sent.text).toContain(await s.code(email));
    expect(sent.key).toMatch(/^10rota-/);
  });
});

describe("a forgotten password", () => {
  const link = async (email: string, after = 0) => (await s.post.next(email, /Choose a new password/, after)).text.match(/#(\S+)/)![1]!;
  const use = (token: string, password = "a newer password") => s.call("POST", "/auth/new-password", { body: { token, password } });

  it("is emailed, works once, signs every device out and says the password changed", async () => {
    const { token, email } = await s.signUp("Forgot");
    expect((await s.call("POST", "/auth/forgot", { body: { email } })).status).toBe(204);
    const t = await link(email);
    expect((await Promise.all([use(t), use(t)])).map((r) => r.status).sort()).toEqual([204, 410]);
    expect((await s.call("GET", "/workspace", { token })).status).toBe(401);
    expect((await signIn(email, "a newer password")).status).toBe(200);
    await s.post.next(email, /was changed/);
  });

  it("gives the owner of an address their account back from someone who joined with it", async () => {
    const thief = await s.signUp("Not Mine", undefined, false);
    await s.call("POST", "/auth/email", { token: thief.token, body: { email: `${randomUUID()}@example.com` } });
    await s.call("POST", "/auth/forgot", { body: { email: thief.email } });
    await use(await link(thief.email));
    expect((await s.call("GET", "/auth/me", { token: thief.token })).status).toBe(401);
    const { body } = await signIn(thief.email, "a newer password");
    expect(await me(body.token)).toMatchObject({ confirmed: true, confirming: null });
  });

  it("tells a stranger nothing, and falls back to an admin when the email fails", async () => {
    const before = s.post.box.asked;
    expect((await s.call("POST", "/auth/forgot", { body: { email: "nobody@example.com" } })).status).toBe(204);
    expect(s.post.box.asked).toBe(before);
    const { email } = await s.signUp("Fallback");
    s.post.box.answer = 500;
    await s.call("POST", "/auth/forgot", { body: { email } });
    await expect.poll(async () => (await s.db.pool.query("select forgot_at from users where email = $1", [email])).rows[0].forgot_at, { timeout: 5000 }).not.toBeNull();
    s.post.box.answer = 200;
  });
});

describe("changing an account", () => {
  it("takes the password to move to a new email, warns the old one and signs other devices out", async () => {
    const { token, email } = await s.signUp("Moving");
    const other = (await signIn(email)).body.token;
    const next = `${randomUUID()}@example.com`;
    const move = (password: string) => s.call("POST", "/auth/email", { token, body: { email: next, password } });
    expect((await move("not it at all")).body).toEqual({ error: "That’s not your password.", field: "password" });
    expect((await move(PASSWORD)).status).toBe(200);
    expect(await me(token)).toMatchObject({ email, confirmed: true, confirming: next });
    await s.confirm(token, await s.code(next));
    expect((await me(token)).email).toBe(next);
    expect((await s.post.next(email, /sign-in email was changed/)).text).not.toContain(next);
    expect((await s.call("GET", "/auth/me", { token: other })).status).toBe(401);
  });

  it("refuses an address that has an account, also when it is taken while waiting", async () => {
    const a = await s.signUp("Has It");
    const b = await s.signUp("Wants It");
    expect((await s.call("POST", "/auth/email", { token: b.token, body: { email: a.email, password: PASSWORD } })).status).toBe(409);
    const free = `${randomUUID()}@example.com`;
    await s.call("POST", "/auth/email", { token: b.token, body: { email: free, password: PASSWORD } });
    const code = await s.code(free);
    await s.signUp("Got There First", free, false);
    expect((await s.confirm(b.token, code)).status).toBe(409);
    expect((await me(b.token)).email).toBe(b.email);
  });

  it("changes the password only with the old one, and keeps this device signed in", async () => {
    const { token, email } = await s.signUp("New Lock");
    const other = (await signIn(email)).body.token;
    const change = (old: string) => s.call("POST", "/auth/password", { token, body: { old, password: "another password" } });
    expect((await change("not it at all")).body.field).toBe("old");
    expect((await change(PASSWORD)).status).toBe(204);
    expect((await s.call("GET", "/auth/me", { token })).status).toBe(200);
    expect((await s.call("GET", "/auth/me", { token: other })).status).toBe(401);
    expect((await signIn(email)).status).toBe(401);
    await s.post.next(email, /was changed/);
  });

  it("signs other devices out, and never another person's", async () => {
    const { token, email } = await s.signUp("Many");
    const stranger = await s.signUp("Stranger");
    const other = (await signIn(email)).body.token;
    expect((await s.call("POST", "/auth/sign-out-others", { token })).body).toEqual({ others: 1 });
    expect((await s.call("GET", "/auth/me", { token: other })).status).toBe(401);
    for (const t of [token, stranger.token]) expect((await s.call("GET", "/auth/me", { token: t })).status).toBe(200);
  });

  it("keeps a picture, shows it only to its owner and refuses anything else", async () => {
    const { token } = await s.signUp("Pictured");
    const stranger = await s.signUp("Curious");
    const set = (photo: string | null) => s.call("POST", "/auth/photo", { token, body: { photo } });
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(90_000, 7)]).toString("base64");
    expect((await set(Buffer.from("<svg onload=alert(1)>").toString("base64"))).status).toBe(400);
    expect((await set(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(100_000)]).toString("base64"))).status).toBe(400);
    expect((await set("A".repeat(200_000))).status).toBe(400);
    expect((await set("A".repeat(500_000))).status).toBe(413);
    expect((await set(jpeg)).status).toBe(204);
    expect((await me(token)).photo).toMatch(/^\d/);
    expect((await me(stranger.token)).photo).toBeNull();
    expect((await s.call("GET", "/auth/photo", { token: stranger.token })).status).toBe(404);
    expect((await s.call("GET", "/auth/photo")).status).toBe(401);
    await set(null);
    expect((await me(token)).photo).toBeNull();
  });

  it("has no email or password to change in the sample shop", async () => {
    const { token } = (await s.call("POST", "/auth/sample")).body;
    expect((await me(token)).confirmed).toBe(true);
    const before = s.post.box.asked;
    expect((await s.call("POST", "/auth/code", { token })).status).toBe(409);
    expect((await s.call("POST", "/auth/email", { token, body: { email: "a@example.com" } })).status).toBe(409);
    expect((await s.call("POST", "/auth/password", { token, body: { old: "x", password: "another password" } })).status).toBe(409);
    expect((await s.act(token, { ...APPROVE, id: "d1" })).status).toBe(200);
    expect(s.post.box.asked).toBe(before);
  });
});

describe("an admin", () => {
  it("needs a code on every new device before anything opens", async () => {
    const boss = await s.admin();
    await later(boss.email);
    const { token } = (await signIn(boss.email, "the admin password")).body;
    for (const [method, path, body] of [["GET", "/admin/overview"], ["POST", "/auth/password", { old: "the admin password", password: "another password" }], ["POST", "/auth/email", { email: "x@example.com" }], ["POST", "/auth/sign-out-others"]] as const)
      expect((await s.call(method, path, { token, body })).status, path).toBe(403);
    expect((await s.call("GET", "/admin/overview", { token: boss.token })).status).toBe(200);
    expect((await s.confirm(token, await s.code(boss.email, 1))).status).toBe(200);
    expect((await s.call("GET", "/admin/overview", { token })).status).toBe(200);
  });
});
