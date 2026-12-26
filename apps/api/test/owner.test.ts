import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { server } from "./server";

let s: Awaited<ReturnType<typeof server>>;
beforeAll(async () => void (s = await server()));
afterAll(() => s?.stop());
const approve = (id = "p1") => ({ type: "post.approve", id, version: 1 });

describe("joining and signing in", () => {
  it("opens to three finished posts and the chosen name", async () => {
    const { token } = await s.signUp("Bola Chairs");
    const ws = await s.open(token);
    expect(ws).toMatchObject({ demo: false, stopped: false, freePosts: 3, business: { name: "Bola Chairs" } });
    expect(ws.posts.map((p) => p.status)).toEqual(["review", "review", "review"]);
  });

  it("refuses a second account for one email, whatever the capitals, even at the same moment", async () => {
    const body = (email: string) => ({ body: { person: "Ada", name: "Twice", email, password: "a long password", agree: true } });
    const both = await Promise.all([s.call("POST", "/auth/sign-up", body("Twice@Example.com")), s.call("POST", "/auth/sign-up", body("twice@example.com"))]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    const { rows } = await s.db.pool.query("select count(*)::int as n from businesses where name = 'Twice'");
    expect(rows[0].n).toBe(1);
  });

  it("says which field is wrong", async () => {
    const r = await s.call("POST", "/auth/sign-up", { body: { person: "Ada", name: "Ada", email: "ada", password: "a long password", agree: true } });
    expect(r).toEqual({ status: 400, body: { error: "Enter an email like ada@example.com", field: "email" } });
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const { email } = await s.signUp("Same Answer");
    const wrong = await s.call("POST", "/auth/sign-in", { body: { email, password: "not the password" } });
    const unknown = await s.call("POST", "/auth/sign-in", { body: { email: "nobody@example.com", password: "not the password" } });
    expect(wrong.status).toBe(401);
    expect(wrong).toEqual(unknown);
  });

  it("pauses after five wrong tries, even sent together, and then refuses the right password", async () => {
    const { email } = await s.signUp("Locked");
    const again = (password: string) => s.call("POST", "/auth/sign-in", { body: { email, password } });
    await Promise.all(Array.from({ length: 5 }, () => again("not the password")));
    expect((await again("a long password")).status).toBe(429);
    await s.db.pool.query("update users set locked_until = now() - interval '1 second' where email = $1", [email]);
    expect((await again("a long password")).status).toBe(200);
  });

  it("ends the sign-in on sign out, and when it has run out", async () => {
    const { token, email } = await s.signUp("Leaving");
    expect((await s.call("POST", "/auth/sign-out", { token })).status).toBe(204);
    expect((await s.call("GET", "/workspace", { token })).status).toBe(401);
    const next = (await s.call("POST", "/auth/sign-in", { body: { email, password: "a long password" } })).body.token;
    await s.db.pool.query("update sessions set expires_at = now() where user_id = (select id from users where email = $1)", [email]);
    expect((await s.call("GET", "/workspace", { token: next })).status).toBe(401);
  });

  it("keeps passwords and sign-in tokens out of the database", async () => {
    const { token, email } = await s.signUp("Secrets");
    const { rows } = await s.db.pool.query("select u.password_hash, s.token_hash from users u join sessions s on s.user_id = u.id where email = $1", [email]);
    expect(rows[0].password_hash).toMatch(/^\$argon2id\$/);
    expect(rows[0].token_hash.toString("utf8")).not.toContain(token);
  });
});

describe("changes", () => {
  it("are kept, and noted once", async () => {
    const { token } = await s.signUp("Kept");
    const r = await s.act(token, approve());
    expect(r.status).toBe(200);
    expect(r.body.ws).toEqual(await s.open(token));
    expect(r.body.ws.posts[0].status).toBe("approved");
    expect(r.body.ws.rev).toBe(1);
  });

  it("happen once when the same request is sent again, even at the same moment", async () => {
    const { token } = await s.signUp("Retry");
    const key = randomUUID();
    const ask = { type: "ask", text: "Will you post without me?" };
    const all = await Promise.all([s.act(token, ask, key), s.act(token, ask, key), s.act(token, ask, key)]);
    expect(all.map((r) => r.status)).toEqual([200, 200, 200]);
    expect((await s.open(token)).chat).toHaveLength(2);
  });

  it("never give away more free posts than there are, when approvals race", async () => {
    const { token } = await s.signUp("Race");
    await s.db.pool.query("update businesses set free_posts = 1 where name = 'Race'");
    const all = await Promise.all(["p1", "p2", "p3"].map((id) => s.act(token, approve(id))));
    expect(all.map((r) => r.status).sort()).toEqual([200, 422, 422]);
    expect((await s.open(token)).posts.filter((p) => p.status === "approved")).toHaveLength(1);
  });

  it("explain a refusal and leave everything as it was", async () => {
    const { token } = await s.signUp("Refused");
    await s.act(token, { type: "post.edit", id: "p1", caption: "New words" });
    const before = await s.open(token);
    const r = await s.act(token, approve());
    expect(r).toEqual({ status: 422, body: { error: "This post has changed. Read it again before you approve it." } });
    expect(await s.open(token)).toEqual(before);
  });

  it("need a known action and a key", async () => {
    const { token } = await s.signUp("Strict");
    expect((await s.act(token, { type: "make.me.admin" })).status).toBe(400);
    expect((await s.call("POST", "/act", { token, body: approve() })).status).toBe(400);
    expect((await s.act(token, approve(), "not-a-key")).status).toBe(400);
  });

  it("keep a long chat short on screen and whole in the records", async () => {
    const { token } = await s.signUp("Chatty");
    await s.db.pool.query("insert into messages (business_id, n, from_who, text) select id, n, 'you', 'Hello' from businesses, generate_series(0, 149) n where name = 'Chatty'");
    const r = await s.act(token, { type: "ask", text: "Hello again" });
    expect(r.status).toBe(200);
    const { rows } = await s.db.pool.query("select count(*)::int as n from messages m join businesses b on b.id = m.business_id where b.name = 'Chatty'");
    expect(rows[0].n).toBe(152);
    expect((await s.open(token)).chat).toHaveLength(100);
  });
});

describe("one business and another", () => {
  it("never meet through the screens", async () => {
    const a = await s.signUp("Shop A");
    const b = await s.signUp("Shop B");
    await s.act(a.token, { type: "business.about", about: "Only A does this kind of work", website: "" });
    expect(JSON.stringify(await s.open(b.token))).not.toContain("Only A");
    expect((await s.open(b.token)).posts[0]!.status).toBe("review");
  });

  it("are kept apart by the database itself, in every table that belongs to a business", async () => {
    const id = async (name: string) => (await s.db.pool.query("select id from businesses where name = $1", [name])).rows[0].id as string;
    const [a, b] = [await id("Shop A"), await id("Shop B")];
    const tables = (await s.db.pool.query("select table_name as t from information_schema.columns where column_name = 'business_id' and table_schema = 'public'")).rows.map((r) => r.t as string);
    expect(tables.length).toBeGreaterThan(5);
    const { rows } = await s.db.pool.query("select relname from pg_class where relname = any($1) and not relrowsecurity", [[...tables, "businesses"]]);
    expect(rows).toEqual([]);
    await s.db.business(b, async (tx) => {
      for (const t of ["posts", "events"]) expect((await tx.query(`select 1 from ${t} where business_id = $1`, [a])).rowCount).toBe(0);
      expect((await tx.query("update posts set n = 9 where business_id = $1", [a])).rowCount).toBe(0);
      expect((await tx.query("select 1 from businesses")).rowCount).toBe(1);
    });
    await expect(s.db.business(b, (tx) => tx.query("insert into messages (business_id, n, from_who, text) values ($1, 0, 'you', 'x')", [a]))).rejects.toThrow(/row-level security/);
    for (const sql of ["select * from users", "select * from emails", "select * from email_codes", "select * from sessions", "update businesses set free_posts = 99", "delete from events", "update events set said = ''"])
      await expect(s.db.business(b, (tx) => tx.query(sql)), sql).rejects.toThrow(/permission denied/);
  });
});

describe("the sample shop", () => {
  it("gives each visitor their own copy, through the same server", async () => {
    const [one, two] = await Promise.all([s.call("POST", "/auth/sample"), s.call("POST", "/auth/sample")]);
    await s.act(one.body.token, approve("d1"));
    expect((await s.open(one.body.token)).posts[0]!.status).toBe("approved");
    expect((await s.open(two.body.token)).posts[0]!.status).toBe("review");
    expect((await s.open(two.body.token)).demo).toBe(true);
  });

  it("has nothing anyone could sign in with", async () => {
    const { rows } = await s.db.pool.query("select u.email, u.password_hash from users u join businesses b on b.id = u.business_id where b.demo");
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.every((r) => r.email === null && r.password_hash === null)).toBe(true);
  });

  it("clears old copies and never a real business", async () => {
    await s.signUp("Real One");
    await s.db.pool.query("update businesses set expires_at = now() - interval '1 minute' where demo");
    await s.db.pool.query("update businesses set created_at = now() - interval '9 years' where name = 'Real One'");
    await s.call("POST", "/auth/sample");
    const { rows } = await s.db.pool.query("select count(*) filter (where demo)::int as samples, count(*) filter (where name = 'Real One')::int as real from businesses");
    expect(rows[0]).toEqual({ samples: 1, real: 1 });
  });
});
