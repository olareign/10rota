"use server";

import type { Action, AdminAction, Settings, Workspace } from "@10rota/shared";
import { refresh, revalidatePath } from "next/cache";
import { call, remember, whoIsHere, type Answer, type Me } from "./server";

/* What a browser may ask us to do. Every input is checked again by our server, so these only pass it on. */

type Entered = { role: Me["role"] };
async function enter(got: Answer<Entered & { token: string }>): Promise<Answer<Entered>> {
  if (!got.ok) return got;
  await remember(got.data.token);
  return { ok: true, data: { role: got.data.role } };
}
export const signUp = async (form: unknown) => enter(await call("/auth/sign-up", { method: "POST", body: form }));
export const signIn = async (form: unknown) => enter(await call("/auth/sign-in", { method: "POST", body: form }));
export const signOut = async () => remember(null);
export const forgot = async (form: unknown) => call<null>("/auth/forgot", { method: "POST", body: form });
export const newPassword = async (form: unknown) => call<null>("/auth/new-password", { method: "POST", body: form });

/** Opens a fresh sample shop. Someone signed in to a real account is asked first, because this signs them out of it. */
export async function openSample(leave: boolean): Promise<Answer<Entered> | { ok: false; signedInAs: string }> {
  const me = leave ? null : await whoIsHere();
  if (me?.email) return { ok: false, signedInAs: me.email };
  return enter(await call("/auth/sample", { method: "POST" }));
}

export const act = async (action: Action, key: string) => call<{ said: string; ws: Workspace }>("/act", { method: "POST", body: action, key });

export async function changeBusiness(id: string, action: AdminAction) {
  const got = await call<{ said: string; link?: string }>(`/admin/businesses/${encodeURIComponent(id)}`, { method: "POST", body: action });
  refresh();
  return got;
}
export async function saveSettings(form: Settings) {
  const got = await call<{ said: string }>("/admin/settings", { method: "POST", body: form });
  // The public page shows the number of free posts, so it is drawn again too.
  revalidatePath("/", "layout");
  return got;
}
