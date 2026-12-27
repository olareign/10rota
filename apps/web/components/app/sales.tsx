"use client";

import type { Workspace } from "@10rota/shared";
import { Button } from "@/components/ui";
import { useDo } from "./use-do";

/** The next hire, offered beside a lead: the moment it would help. */
export function SalesManager({ ws }: { ws: Workspace }) {
  const run = useDo();
  return (
    <section className="card hire">
      <h2>Sales manager</h2>
      <p className="soft-text">Follows up your leads and books meetings.</p>
      {ws.salesWaiting ? (
        <span className="tag good">You’re on the waiting list</span>
      ) : (
        <Button onClick={() => run({ type: "sales.wait" })}>Join the waiting list</Button>
      )}
    </section>
  );
}
