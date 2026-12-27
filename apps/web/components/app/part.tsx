import type { ReactNode } from "react";

/** One subject on a long page: what it is on the left, what to do about it on the right. `one` is for a single box, which the heading already names. */
export const Part = ({ title, text, count, id, one, children }: { title: string; text: ReactNode; count?: string; id?: string; one?: boolean; children: ReactNode }) => (
  <section className={one ? "card part one" : "card part"} id={id}>
    <header>
      <h2>{title}</h2>
      <p className="soft-text">{text}</p>
      {count && <p className="small soft-text">{count}</p>}
    </header>
    <div className="stack">{children}</div>
  </section>
);
