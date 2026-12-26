import { afterAll, beforeAll, expect, it } from "vitest";
import { readConfig } from "../src/config";
import { server } from "./server";

let s: Awaited<ReturnType<typeof server>>;
beforeAll(async () => void (s = await server({ emails: false })));
afterAll(() => s?.stop());

it("works without emails: nobody is asked for a code, and an admin sees who forgot a password", async () => {
  const boss = await s.admin();
  const { token, email } = await s.signUp("No Emails");
  expect((await s.act(token, { type: "post.approve", id: "p1", version: 1 })).status).toBe(200);
  await s.call("POST", "/auth/forgot", { body: { email } });
  await expect.poll(async () => (await s.overview(boss.token)).attention.password).toBe(1);
  expect((await s.overview(boss.token)).emailsOn).toBe(false);
  expect((await s.call("POST", "/auth/email", { token, body: { email: "new@example.com", password: "a long password" } })).status).toBe(409);
});

it("refuses a key without a sender, and a stand-in for Resend in production", () => {
  const base = { NODE_ENV: "production", DATABASE_URL: "postgres://x", WEB_KEY: "k".repeat(32), WEB_URL: "http://a.test", RESEND_API_KEY: "re_secret" };
  expect(() => readConfig(base)).toThrow(/RESEND_FROM/);
  expect(() => readConfig({ ...base, RESEND_FROM: "10rota <a@b.co>", RESEND_URL: "http://elsewhere.test" })).toThrow(/RESEND_URL/);
  expect(readConfig({ ...base, RESEND_FROM: "10rota <a@b.co>" }).RESEND_URL).toBe("https://api.resend.com");
});
