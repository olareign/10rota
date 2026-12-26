"use client";

import type { Workspace } from "@10rota/shared";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { useNow, useWorkspace } from "@/lib/workspace";

/** Every app page. The layout has already loaded the records and dealt with nobody being signed in. */
export function PageOf({ children }: { children: (ws: Workspace, now: Date) => ReactNode }) {
  const ws = useWorkspace();
  const now = useNow();
  return ws && <div className="page">{children(ws, now)}</div>;
}

export const Head = ({ title, text, back }: { title: string; text?: string; back?: { href: string; label: string } }) => (
  <header className="head">
    {back && (
      <Link className="back" href={back.href}>
        <ArrowLeft />
        {back.label}
      </Link>
    )}
    <h1>{title}</h1>
    {text && <p className="soft-text">{text}</p>}
  </header>
);
