import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/ui";
import "@/styles/app.css";

/** A page anyone can read: the logo, then words. */
export const PlainPage = ({ children }: { children: ReactNode }) => (
  <main className="gate-form solo soft">
    <Link href="/" aria-label="10rota home">
      <Logo />
    </Link>
    {children}
  </main>
);
