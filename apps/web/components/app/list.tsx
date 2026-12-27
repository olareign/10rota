"use client";

import { LayoutGrid, Rows3 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { useKept } from "@/lib/keep";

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
  grid,
}: {
  what: string;
  items: readonly T[];
  words: (t: T) => string;
  filters: readonly { label: string; keep: (t: T) => boolean }[];
  sorts: readonly { label: string; by: (a: T, b: T) => number }[];
  row: (t: T) => ReactNode;
  empty: ReactNode;
  /** Rows that start with a picture can be seen as a grid too. The rows are the same; only the CSS changes. */
  grid?: boolean;
}) {
  const [text, setText] = useState("");
  const [filter, setFilter] = useState(-1);
  const [sort, setSort] = useState(0);
  const [page, setPage] = useState(0);
  const [view, setView] = useKept("view", "list");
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
      <div className={grid ? "tools viewed" : "tools"}>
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
        {grid && (
          <div className="views" role="group" aria-label="View">
            <button type="button" aria-label="List" title="List" aria-pressed={view === "list"} onClick={() => setView("list")}>
              <Rows3 />
            </button>
            <button type="button" aria-label="Grid" title="Grid" aria-pressed={view === "grid"} onClick={() => setView("grid")}>
              <LayoutGrid />
            </button>
          </div>
        )}
      </div>
      {found.length ? (
        <ul className={grid ? "rows both" : "rows"}>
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
