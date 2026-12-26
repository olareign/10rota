"use client";

import Link from "next/link";
import { Art, Button } from "@/components/ui";

export default function Problem({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="empty" style={{ minHeight: "100dvh", alignContent: "center" }}>
      <Art name="wrench-screwdriver-32" size={56} />
      <h1>Something went wrong</h1>
      <p>Your work is safe. Try again, or go back to Home.</p>
      <div className="acts">
        <Link className="b" href="/app">
          Go to Home
        </Link>
        <Button look="go" onClick={reset}>
          Try again
        </Button>
      </div>
    </main>
  );
}
