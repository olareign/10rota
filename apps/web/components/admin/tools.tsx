"use client";

import type { Page } from "@10rota/shared";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui";

type Choice = { name: string; label: string; options: Record<string, string> };

/** Search, choices and pages for a list the server looks up. They live in the address, so a list can be shared or reloaded. */
export function AdminList({ what, one, find = what, page, choices = [], empty, children }: { what: string; one: string; /** What the search looks through, when that isn’t what the list counts. */ find?: string; page: Page<unknown>; choices?: readonly Choice[]; empty: string; children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const query = useSearchParams();
  const [text, setText] = useState(query.get("search") ?? "");
  const [waiting, begin] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const go = (change: Record<string, string>) => {
    const next = new URLSearchParams(location.search);
    for (const [k, v] of Object.entries({ page: "", ...change })) if (v) next.set(k, v);
      else next.delete(k);
    begin(() => router.replace(`${path}?${next}`, { scroll: false }));
  };
  const narrowed = !!query.get("search") || choices.some((c) => query.get(c.name) && query.get(c.name) !== Object.keys(c.options)[0]);
  return (
    <>
      <div className={choices.length ? "tools" : "tools one"}>
        <input
          type="search"
          aria-label={`Search ${find}`}
          placeholder={`Search ${find}`}
          maxLength={100}
          value={text}
          onChange={(e) => {
            const search = e.target.value;
            setText(search);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => go({ search }), 300);
          }}
        />
        {choices.map((c) => (
          <select key={c.name} aria-label={c.label} value={query.get(c.name) ?? Object.keys(c.options)[0]} onChange={(e) => go({ [c.name]: e.target.value })}>
            {Object.entries(c.options).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        ))}
      </div>
      <div className={waiting ? "waiting" : ""} aria-busy={waiting}>
        {page.items.length ? (
          children
        ) : (
          <div className="card empty">
            <h2>{narrowed ? "Nothing matches" : empty}</h2>
            {narrowed && <p>Try another word, or show everything.</p>}
          </div>
        )}
      </div>
      <div className="pager">
        <span className="small soft-text" role="status">
          {page.total} {page.total === 1 ? one : what}
          {page.totalPages > 1 && `, page ${page.page} of ${page.totalPages}`}
        </span>
        {page.totalPages > 1 && (
          <div className="acts">
            <Button disabled={page.page <= 1} onClick={() => go({ page: String(page.page - 1) })}>
              Back
            </Button>
            <Button disabled={page.page >= page.totalPages} onClick={() => go({ page: String(page.page + 1) })}>
              Next
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
