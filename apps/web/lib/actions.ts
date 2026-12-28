"use server";

import type { AccountAction, Action, AdminAction, DeletionAction, Me, Settings, Workspace, Writing } from "@10rota/shared";
import { refresh, revalidatePath } from "next/cache";
import { call, remember, whoIsHere, type Answer } from "./server";

/* What a browser may ask us to do. Every input is checked again by our server, so these only pass it on. */

type Entered = { role: Me["role"]; /** Whether the code to confirm their email went out. */ emailed?: "sent" | "failed" | "off" };
async function enter(got: Answer<Entered & { token: string }>): Promise<Answer<Entered>> {
  if (!got.ok) return got;
  await remember(got.data.token);
  const { role, emailed } = got.data;
  return { ok: true, data: { role, ...(emailed && { emailed }) } };
}
export const signUp = async (form: unknown) => enter(await call("/auth/sign-up", { method: "POST", body: form }));
export const signIn = async (form: unknown) => enter(await call("/auth/sign-in", { method: "POST", body: form }));
export const signOut = async () => remember(null);
export const forgot = async (form: unknown) => call<null>("/auth/forgot", { method: "POST", body: form });
export const newPassword = async (form: unknown) => call<null>("/auth/new-password", { method: "POST", body: form });

const post = <T>(path: string, body?: unknown) => call<T>(path, { method: "POST", ...(body !== undefined && { body }) });
export const sendCode = async () => post<{ email: string }>("/auth/code");
export const confirmCode = async (form: unknown) => post<{ email: string }>("/auth/confirm", form);
export const changeEmail = async (form: unknown) => post<{ email: string }>("/auth/email", form);
export const changePassword = async (form: unknown) => post<null>("/auth/password", form);
export const saveName = async (form: unknown) => post<null>("/auth/profile", form);
export const savePhoto = async (form: { photo: string | null }) => post<null>("/auth/photo", form);
export const signOutOthers = async () => post<{ others: number }>("/auth/sign-out-others");

export const askDeletion = async (form: unknown) => post<null>("/deletion/ask", form);
export const confirmDeletion = async (form: unknown) => gone(await post<{ code: string }>("/deletion/confirm", form));
export const deleteMine = async (form: unknown) => gone(await post<{ code: string }>("/deletion/mine", form));
/** The account is gone, so this device forgets it too. Someone signed in to a different one stays signed in. */
async function gone<T>(got: Answer<T>): Promise<Answer<T>> {
  if (got.ok && !(await whoIsHere())) await remember(null);
  return got;
}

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
export async function changeAccounts(action: AccountAction) {
  const got = await call<{ said: string }>("/admin/accounts", { method: "POST", body: action });
  refresh();
  return got;
}
export async function changeDeletion(action: DeletionAction) {
  const got = await call<{ said: string }>("/admin/deletions", { method: "POST", body: action });
  refresh();
  return got;
}
export async function saveWriting(form: Writing) {
  const got = await call<{ said: string }>("/admin/writing", { method: "POST", body: form });
  refresh();
  return got;
}
export async function saveSettings(form: Settings) {
  const got = await call<{ said: string }>("/admin/settings", { method: "POST", body: form });
  // The public page shows the number of free posts, so it is drawn again too.
  revalidatePath("/", "layout");
  return got;
}
