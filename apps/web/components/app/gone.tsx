import Link from "next/link";
import { Art } from "@/components/ui";

export const Gone = ({ what, href }: { what: "post" | "lead"; href: string }) => (
  <div className="card empty">
    <Art name="image-48" size={52} />
    <h1>This {what} isn’t here</h1>
    <p>It may have been removed, or the link may be old.</p>
    <Link className="b go" href={href}>
      See all {what}s
    </Link>
  </div>
);
