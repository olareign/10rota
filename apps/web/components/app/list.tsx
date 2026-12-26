"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui";

const PAGE = 8;

/** The one list: search, filter, sort and pages. Posts and Leads only say what a row is. */
export function List<T extends { id: string }>({
  what,
  items,
  words,
  filters,
  sorts,
  row,
  empty,
}: {
  what: string;
  items: readonly T[];
  words: (t: T) => string;
  filters: readonly { label: string; keep: (t: T) => boolean }[];
  sorts: readonly { label: string; by: (a: T, b: T) => number }[];
  row: (t: T) => ReactNode;
  empty: ReactNode;
}) {
  const [text, setText] = useState("");
  const [filter, setFilter] = useState(-1);
  const [sort, setSort] = useState(0);
  const [page, setPage] = useState(0);
  if (items.length === 0) return <div className="card">{empty}</div>;

  const wanted = text.trim().toLowerCase();
  const found = items
    .filter((t) => (filters[filter]?.keep(t) ?? true) && words(t).toLowerCase().includes(wanted))
    .sort(sorts[sort]?.by);
  const pages = Math.max(1, Math.ceil(found.length / PAGE));
  const at = Math.min(page, pages - 1);
  const first = (change: () => void) => {
    change();
    setPage(0);
  };
  return (
    <>
      <div className="tools">
        <input type="search" aria-label={`Search ${what}`} placeholder={`Search ${what}`} value={text} onChange={(e) => first(() => setText(e.target.value))} />
        <select aria-label="Show" value={filter} onChange={(e) => first(() => setFilter(+e.target.value))}>
          <option value={-1}>All {what}</option>
          {filters.map((f, i) => (
            <option key={f.label} value={i}>
              {f.label}
            </option>
          ))}
        </select>
        <select aria-label="Sort by" value={sort} onChange={(e) => first(() => setSort(+e.target.value))}>
          {sorts.map((s, i) => (
            <option key={s.label} value={i}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      {found.length ? (
        <ul className="rows">
          {found.slice(at * PAGE, (at + 1) * PAGE).map((t) => (
            <li key={t.id}>{row(t)}</li>
          ))}
        </ul>
      ) : (
        <div className="card empty">
          <h2>Nothing matches</h2>
          <p>Try another word or show everything.</p>
          <Button
            onClick={() => {
              setText("");
              setFilter(-1);
            }}
          >
            Show all {what}
          </Button>
        </div>
      )}
      <div className="pager">
        <span className="small soft-text" role="status">
          {found.length} of {items.length} {what}
        </span>
        {pages > 1 && (
          <div className="acts">
            <Button disabled={at === 0} onClick={() => setPage(at - 1)}>
              Back
            </Button>
            <Button disabled={at === pages - 1} onClick={() => setPage(at + 1)}>
              Next
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
