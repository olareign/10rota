import Link from "next/link";
import { Art } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="empty" style={{ minHeight: "100dvh", alignContent: "center" }}>
      <Art name="home-48" size={56} />
      <h1>This page isn’t here</h1>
      <p>The link may be old, or the page may have moved.</p>
      <Link className="b go" href="/app">
        Go to Home
      </Link>
    </main>
  );
}
