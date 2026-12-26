"use client";

import { act, demoWorkspace, newWorkspace, workspaceSchema, type Action, type Kind, type Result, type Workspace } from "@tenrota/shared";
import { useSyncExternalStore } from "react";

/* Where the screens read and change records. For the design review the records live in this browser. When the server is
   ready, only this file changes: `send` posts the same Action, and the server runs the same `act`. */

const KEY = "tenrota.workspace";
let current: Workspace | null | undefined;
const watchers = new Set<() => void>();

function read(): Workspace | null {
  if (current !== undefined) return current;
  try {
    const found = workspaceSchema.safeParse(JSON.parse(localStorage.getItem(KEY) ?? "null"));
    current = found.success ? found.data : null;
  } catch {
    current = null;
  }
  return current;
}

function write(ws: Workspace | null) {
  current = ws;
  try {
    if (ws) localStorage.setItem(KEY, JSON.stringify(ws));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage can be full or refused. The work carries on in memory for this visit.
  }
  watchers.forEach((w) => w());
}

const watch = (w: () => void) => {
  watchers.add(w);
  const other = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    current = undefined;
    w();
  };
  addEventListener("storage", other);
  return () => {
    watchers.delete(w);
    removeEventListener("storage", other);
  };
};

/** undefined while loading, null when nobody has signed up here. */
export const useWorkspace = () => useSyncExternalStore<Workspace | null | undefined>(watch, read, () => undefined);

export function send(a: Action): Result {
  const ws = read();
  if (!ws) return { ok: false, error: "Sign up or open the sample business first." };
  const result = act(ws, a, new Date());
  if (result.ok && result.ws !== ws) write(result.ws);
  return result;
}

export const start = (business: { name: string; kind: Kind }) => write(newWorkspace(business, new Date()));
export const startDemo = () => write(demoWorkspace(new Date()));
export const leave = () => write(null);

let minute: Date | undefined;
const tick = (w: () => void) => {
  const t = setInterval(() => {
    minute = new Date();
    w();
  }, 60_000);
  return () => clearInterval(t);
};
const EPOCH = new Date(0);
/** The time, moving once a minute, so "5 min left" stays true without a reload. */
export const useNow = () => useSyncExternalStore(tick, () => (minute ??= new Date()), () => EPOCH);
