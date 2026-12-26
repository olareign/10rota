import "server-only";
import { FREE_POSTS, type Me, type Settings } from "@10rota/shared";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

/* The only place the web app talks to our server. The sign-in token stays in a cookie that scripts in the browser can't
   read, and never reaches a page. */

export type Answer<T> = { ok: true; data: T } | { ok: false; status: number; error: string; field?: string };

const COOKIE = "rota_session";
const settings = () => z.object({ API_URL: z.url(), WEB_KEY: z.string().min(32) }).parse(process.env);
/** Long enough for a server that was asleep to wake up. */
const WAIT = 60_000;
const LOST: Answer<never> = { ok: false, status: 0, error: "We couldn’t reach 10rota. Check your connection and try again." };

async function ask<T>(path: string, init: RequestInit): Promise<Answer<T>> {
  const { API_URL, WEB_KEY } = settings();
  try {
    const res = await fetch(API_URL + path, {
      signal: AbortSignal.timeout(WAIT),
      ...init,
      headers: { "x-web-key": WEB_KEY, "content-type": "application/json", ...init.headers },
    });
    const text = await res.text();
    const body = text ? JSON.parse(text) : null;
    return res.ok ? { ok: true, data: body as T } : { ok: false, status: res.status, ...body };
  } catch (e) {
    console.error(`No answer from the server for ${path}:`, e instanceof Error ? e.message : e);
    return LOST;
  }
}

export async function call<T>(path: string, { body, key, method = "GET" }: { method?: "GET" | "POST"; body?: unknown; key?: string } = {}) {
  const token = (await cookies()).get(COOKIE)?.value;
  // The last address is the one our own host saw. Anything before it could have been typed in by the visitor.
  const from = (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return ask<T>(path, {
    method,
    cache: "no-store",
    headers: { ...(token && { authorization: `Bearer ${token}` }), ...(key && { "idempotency-key": key }), ...(from && { "x-visitor": from }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
}

/** For a page that can't be drawn without its records. */
export async function load<T>(path: string, otherHome: "/app" | "/admin"): Promise<T> {
  const got = await call<T>(path);
  if (got.ok) return got.data;
  if (got.status === 401) redirect("/sign-in");
  if (got.status === 403) redirect(got.field === "code" ? "/confirm" : otherHome);
  if (got.status === 404) notFound();
  throw new Error(got.error);
}

export async function whoIsHere(): Promise<Me | null> {
  if (!(await cookies()).has(COOKIE)) return null;
  const me = await call<Me>("/auth/me");
  return me.ok ? me.data : null;
}

/** The signed-in person's picture, passed straight through. */
export async function myPhoto(): Promise<ArrayBuffer | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const { API_URL, WEB_KEY } = settings();
  const res = await fetch(`${API_URL}/auth/photo`, { signal: AbortSignal.timeout(WAIT), cache: "no-store", headers: { "x-web-key": WEB_KEY, authorization: `Bearer ${token}` } }).catch(() => null);
  return res?.ok ? res.arrayBuffer() : null;
}

/** Remembers a sign-in on this device, and ends the one that was there before. */
export async function remember(token: string | null) {
  const jar = await cookies();
  if (jar.has(COOKIE)) await call("/auth/sign-out", { method: "POST" });
  if (token) jar.set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 30 * 86_400 });
  else jar.delete(COOKIE);
}

/** What a new business gets. The public page must open even when the server can't answer. */
export async function offer(): Promise<Settings> {
  if (!process.env.API_URL) return { freePosts: FREE_POSTS, signUpsOpen: true };
  const got = await ask<Settings>("/offer", { next: { revalidate: 60 } });
  return got.ok ? got.data : { freePosts: FREE_POSTS, signUpsOpen: true };
}
