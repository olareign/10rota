"use client";

import { usePathname } from "next/navigation";

/** What is on its way, so the placeholder has the shape of the page that replaces it. */
type SkeletonKind = "home" | "list" | "posts" | "staff" | "parts" | "detail" | "form" | "chat";

const Bar = ({ k }: { k?: string }) => <span className={k ? `sk sk--${k}` : "sk"} />;
const times = (n: number) => Array.from({ length: n }, (_, i) => i);

const Lines = () => (
  <div className="sk-lines">
    <Bar />
    <Bar k="mid" />
    <Bar k="short" />
  </div>
);
const Rows = ({ n, grid }: { n: number; grid?: boolean }) => (
  <ul className={grid ? "rows both" : "rows"}>
    {times(n).map((i) => (
      <li key={i} className="row">
        <Bar k="thumb" />
        <div className="sk-lines">
          <Bar k="mid" />
          <Bar k="short" />
        </div>
        <Bar k="chip" />
      </li>
    ))}
  </ul>
);
const Photo = () => (
  <div className="card sk-lines">
    <Bar k="photo" />
    <Lines />
    <Bar k="control" />
  </div>
);
const Panel = () => (
  <div className="card sk-lines">
    <Bar k="big" />
    <Lines />
    <Bar k="control" />
  </div>
);

const BODY: Record<SkeletonKind, React.ReactNode> = {
  home: (
    <>
      <div className="figures">
        {times(4).map((i) => (
          <div key={i} className="sk-lines">
            <Bar k="mid" />
            <Bar k="big" />
          </div>
        ))}
      </div>
      <div className="cols home">
        <Photo />
        <Panel />
      </div>
    </>
  ),
  list: (
    <>
      <div className="tools">
        <Bar k="control" />
        <Bar k="control" />
        <Bar k="control" />
      </div>
      <Rows n={6} />
    </>
  ),
  posts: (
    <>
      <div className="tools viewed">
        <Bar k="control" />
        <Bar k="control" />
        <Bar k="control" />
        <span className="views sk sk--control" />
      </div>
      <Rows n={8} grid />
    </>
  ),
  staff: (
    <>
      <div className="card">
        <Lines />
      </div>
      <div className="cols even">
        <Panel />
        <Panel />
      </div>
    </>
  ),
  parts: (
    <>
      {times(4).map((i) => (
        <div key={i} className="card part">
          <Lines />
          <div className="sk-lines">
            <Bar k="control" />
            <Bar k="mid" />
          </div>
        </div>
      ))}
    </>
  ),
  detail: (
    <div className="cols">
      <Photo />
      <Panel />
    </div>
  ),
  form: (
    <div className="cols">
      <Panel />
      <Panel />
    </div>
  ),
  chat: <Panel />,
};

/** The Dosinex admin loader: shimmer shapes shown while a page's records load. */
const PageSkeleton = ({ kind }: { kind: SkeletonKind }) => (
  <div className="page sk-page" role="status" aria-busy="true">
    <span className="vh">Loading…</span>
    <Bar k="title" />
    {BODY[kind]}
  </div>
);

const KIND: Record<string, SkeletonKind> = { posts: "posts", leads: "list", businesses: "list", history: "list", staff: "staff", business: "parts", settings: "form", writing: "home", accounts: "list", account: "form", ask: "chat" };
/** The placeholder for whichever page is on its way. */
export function Loading() {
  const [, , part, id] = usePathname().split("/");
  return <PageSkeleton kind={id === "connect" ? "parts" : id ? "detail" : (KIND[part ?? ""] ?? "home")} />;
}
