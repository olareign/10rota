import Link from "next/link";

export const Gone = ({ what, href }: { what: "post" | "lead" | "page"; href: string }) => (
  <div className="card empty">
    <h1>This {what} isn’t here</h1>
    <p>It may have been removed, or the link may be old.</p>
    <Link className="b go" href={href}>
      {what === "page" ? "Go back" : `See all ${what}s`}
    </Link>
  </div>
);
