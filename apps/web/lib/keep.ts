import { useSyncExternalStore } from "react";

/** How someone likes their screen. Kept on their device and put on <html> before the first paint, by app/layout.tsx, so CSS can follow it without a flash. */
type Kept = { menu: "full" | "small"; view: "list" | "grid" };

const heard = new Set<() => void>();
const listen = (f: () => void) => {
  heard.add(f);
  return () => heard.delete(f);
};

export function useKept<K extends keyof Kept>(name: K, first: Kept[K]) {
  const value = useSyncExternalStore(
    listen,
    () => (document.documentElement.dataset[name] as Kept[K] | undefined) ?? first,
    () => first,
  );
  const set = (next: Kept[K]) => {
    document.documentElement.dataset[name] = next;
    try {
      localStorage.setItem(`10rota.${name}`, next);
    } catch {
      // Private windows can refuse storage; the choice then lasts for this visit only.
    }
    heard.forEach((f) => f());
  };
  return [value, set] as const;
}
