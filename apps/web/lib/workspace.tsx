"use client";

import { nextToWrite, type Action, type Me, type Workspace, type Write, type Written } from "@10rota/shared";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { act } from "./actions";
import { ask } from "./ask";
import { newKey } from "./new-key";

/* Where the screens read and change records. The server owns them; this holds the latest answer. */

export type Done = { ok: true; said: string } | { ok: false; error: string };
export type Wrote = { ok: true; said: string; facts: string[] } | { ok: false; error: string };
type Here = {
  ws: Workspace;
  me: Me;
  now: Date;
  send: (a: Action) => Promise<Done>;
  /** Asks the staff to write. Takes seconds, and nothing else has to wait for it. */
  write: (w: Write) => Promise<Wrote>;
  /** Adds a photo, or takes one away. */
  photo: (change: { add: string } | { remove: string }) => Promise<Done>;
  /** The post being written without being asked: its id, "new", or null. */
  making: string | null;
};
const Place = createContext<Here | null>(null);

const MINUTE = 60_000;
export function WorkspaceProvider({ first, me, at, children }: { first: Workspace; me: Me; at: string; children: ReactNode }) {
  const router = useRouter();
  const [latest, setLatest] = useState(first);
  const [now, setNow] = useState(() => new Date(at));
  // Answers can arrive out of order. The one with the higher number is the newer one.
  const ws = first.rev > latest.rev ? first : latest;

  useEffect(() => {
    let checked = Date.now();
    const tick = setInterval(() => setNow(new Date()), MINUTE);
    // Coming back to the page after a while: another device or an admin may have changed something.
    const back = () => {
      if (document.visibilityState !== "visible") return;
      setNow(new Date());
      if (Date.now() - checked < MINUTE) return;
      checked = Date.now();
      router.refresh();
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(tick);
      document.removeEventListener("visibilitychange", back);
    };
  }, [router]);

  const send = useCallback(
    async (action: Action): Promise<Done> => {
      const key = newKey();
      // The same key makes a second try safe: if the first one worked, we get its answer back.
      const once = () => act(action, key).catch(() => null);
      let got = await once();
      if (!got || (!got.ok && (got.status === 0 || got.status >= 500))) got = await once();
      if (!got) return { ok: false, error: "We couldn’t reach 10rota. Check your connection and try again." };
      if (got.ok) {
        const { ws: next, said } = got.data;
        setLatest((old) => (next.rev >= old.rev ? next : old));
        return { ok: true, said };
      }
      if (got.status === 401) router.replace("/sign-in");
      return { ok: false, error: got.error };
    },
    [router],
  );
  const take = useCallback(
    async (path: string, body: unknown) => {
      const got = await ask<Written>(path, body);
      if (got.ok) setLatest((old) => (got.data.ws.rev >= old.rev ? got.data.ws : old));
      else if (got.status === 401) router.replace("/sign-in");
      return got;
    },
    [router],
  );
  const write = useCallback(
    async (w: Write): Promise<Wrote> => {
      const got = await take("/me/write", w);
      return got.ok ? { ok: true, said: got.data.said, facts: got.data.facts ?? [] } : { ok: false, error: got.error };
    },
    [take],
  );
  const photo = useCallback(
    async (change: { add: string } | { remove: string }): Promise<Done> => {
      const got = await ("add" in change ? take("/me/photos", { photo: change.add }) : take(`/me/photos/${change.remove}`, {}));
      return got.ok ? { ok: true, said: got.data.said } : { ok: false, error: got.error };
    },
    [take],
  );

  // The next post is asked for from here, so nothing has to run on the server while nobody is looking. If it doesn't work,
  // it is left until the page is opened again. The posts already there stay as they are.
  const [making, setMaking] = useState<string | null>(null);
  const tries = useRef(8);
  const busy = useRef(false);
  const due = me.confirmed ? nextToWrite(ws) : null;
  useEffect(() => {
    if (!due || busy.current || !tries.current) return;
    busy.current = true;
    setMaking(due);
    void take("/me/write", { type: "next" } satisfies Write).then(async (got) => {
      // Another screen is already on it. Look again in a moment.
      if (!got.ok) {
        tries.current = got.status === 409 ? tries.current - 1 : 0;
        if (tries.current) await new Promise((r) => setTimeout(r, 4000)).then(() => router.refresh());
      }
      busy.current = false;
      setMaking(null);
    });
  }, [due, making, take, router]);

  // While a post is on its way, look again every few seconds. It stops by itself, so a page left open doesn't ask forever.
  const next = Math.min(...ws.sends.map((s) => (s.status === "sending" ? 0 : s.status === "waiting" ? Date.parse(s.due) : Infinity)));
  useEffect(() => {
    const wait = Math.max(0, next - Date.now());
    if (wait > 24 * 60 * MINUTE) return;
    let left = 60;
    let look: ReturnType<typeof setInterval>;
    const start = setTimeout(() => {
      look = setInterval(() => {
        if (document.visibilityState === "visible") router.refresh();
        if (!--left) clearInterval(look);
      }, 5000);
    }, wait);
    return () => {
      clearTimeout(start);
      clearInterval(look);
    };
  }, [next, router]);

  const here = useMemo(() => ({ ws, me, now, send, write, photo, making }), [ws, me, now, send, write, photo, making]);
  return <Place value={here}>{children}</Place>;
}

export const useHere = () => {
  const here = useContext(Place);
  if (!here) throw new Error("This part needs <WorkspaceProvider>");
  return here;
};
/** null while the records are still on their way, which only the menu ever sees. */
export const useWorkspace = () => useContext(Place)?.ws ?? null;
export const useMe = () => useContext(Place)?.me ?? null;
export const useNow = () => useHere().now;
