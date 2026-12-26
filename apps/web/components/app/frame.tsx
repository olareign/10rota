"use client";

import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Logo, ThemeButton } from "@/components/ui";

export type Place = { href: string; label: string; icon: LucideIcon; tour?: string; waiting?: number };

/** The menu and top bar around every signed-in page, for owners and for admins. The first place is home. */
export function Frame({ places, right, children }: { places: readonly Place[]; right: ReactNode; children: ReactNode }) {
  const path = usePathname();
  const home = places[0]!.href;
  return (
    <div className="app">
      <a className="skip" href="#main">
        Skip to the page
      </a>
      <header className="bar">
        <Link href={home} aria-label="10rota, your home page">
          <Logo />
        </Link>
        <div className="acts">
          <ThemeButton />
          {right}
        </div>
      </header>
      <nav className="menu" aria-label="Main">
        {places.map(({ href, label, icon: Icon, tour, waiting }) => (
          <Link key={href} href={href} data-tour={tour} aria-current={(href === home ? path === home : path.startsWith(href)) ? "page" : undefined}>
            <Icon />
            <span>{label}</span>
            {!!waiting && (
              <em>
                {waiting}
                <span className="vh"> waiting</span>
              </em>
            )}
          </Link>
        ))}
      </nav>
      <main id="main" className="main">
        {children}
      </main>
    </div>
  );
}
