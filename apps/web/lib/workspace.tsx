"use client";

import type { Action, Me, Workspace } from "@10rota/shared";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { act } from "./actions";
import { newKey } from "./new-key";

/* Where the screens read and change records. The server owns them; this holds the latest answer. */

export type Done = { ok: true; said: string } | { ok: false; error: string };
type Here = { ws: Workspace; me: Me; now: Date; send: (a: Action) => Promise<Done> };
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
  const here = useMemo(() => ({ ws, me, now, send }), [ws, me, now, send]);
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
