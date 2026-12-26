import { afterAll, beforeAll, expect, it } from "vitest";
import { server } from "./server";

let s: Awaited<ReturnType<typeof server>>;
beforeAll(async () => void (s = await server({ limits: "on" })));
afterAll(() => s?.stop());

it("slows down one visitor who keeps trying, and nobody else", async () => {
  const from = (ip: string) => s.call("POST", "/auth/sign-in", { headers: { "x-visitor": ip }, body: { email: "nobody@example.com", password: "guess" } });
  const tries = await Promise.all(Array.from({ length: 12 }, () => from("203.0.113.5")));
  expect(tries.filter((r) => r.status === 429)).toHaveLength(2);
  expect(tries.find((r) => r.status === 429)!.body.error).toBe("Too many tries. Wait a minute, then try again.");
  expect((await from("203.0.113.9")).status).toBe(401);
});
