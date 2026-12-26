import { newKey } from "./new-key";
import type { Answer } from "./server";

const LOST: Answer<never> = { ok: false, status: 0, error: "We couldn’t reach 10rota. Check your connection and try again." };

/** Sends something that can take a while. Server actions go one at a time, so a slow one would hold up every other tap. */
export async function ask<T>(path: string, body: unknown): Promise<Answer<T>> {
  const key = newKey();
  const once = async (): Promise<Answer<T>> => {
    const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": key }, body: JSON.stringify(body) }).catch(() => null);
    return (await res?.json().catch(() => null)) ?? LOST;
  };
  const got = await once();
  // The same key makes a second try safe: it waits for the first one's answer instead of asking twice.
  return !got.ok && got.status === 0 ? once() : got;
}
