"use client";

import { Art, Button } from "@/components/ui";

export default function Problem({ retry }: { error: Error; retry: () => void }) {
  return (
    <main className="empty" style={{ minHeight: "100dvh", alignContent: "center" }}>
      <Art name="wrench-screwdriver-32" size={56} />
      <h1>Something went wrong</h1>
      <p>Your work is safe. Try again, or go back to Home.</p>
      <div className="acts">
        <a className="b" href="/app">
          Go to Home
        </a>
        <Button look="go" onClick={() => retry()}>
          Try again
        </Button>
      </div>
    </main>
  );
}
