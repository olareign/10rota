import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Art, Logo, ThemeButton } from "@/components/ui";
import "@/styles/app.css";

/** The page around signing up, signing in and choosing a password. The form comes first for a keyboard or screen reader, and
    sits on the right. */
export const Gate = ({ children }: { children: ReactNode }) => (
  <div className="gate">
    <main className="gate-form">
      <div className="gate-top">
        <Link href="/" aria-label="10rota home">
          <Logo />
        </Link>
        <ThemeButton />
      </div>
      <div className="gate-body">{children}</div>
    </main>
    <aside className="gate-art">
      <Image src="/photos/shop.jpg" alt="" fill sizes="50vw" priority />
      <div className="card">
        <Art name="shield-checkmark-48" size={40} />
        <p>
          <b>You stay the boss.</b> Nothing goes out until you approve it.
        </p>
      </div>
    </aside>
  </div>
);
export const Problem = ({ children }: { children: ReactNode }) => (
  <p className="note bad" role="alert">
    {children}
  </p>
);
