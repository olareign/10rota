"use client";

import type { Me } from "@10rota/shared";
import { Bell, ChevronDown, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import { Logo, ThemeButton } from "@/components/ui";
import { Finder, type Found } from "./finder";
import { MyFace } from "./my-face";
import { SignOut } from "./sign-out";

export type Place = { href: string; label: string; icon: LucideIcon; tour?: string; waiting?: number | undefined; /** Left out of the phone's bottom bar, which has room for five. */ wide?: boolean };
export type News = { href: string; text: string };
type FrameProps = {
  home: string;
  groups: readonly { label?: string; places: readonly Place[] }[];
  /** Shown above the bottom of the menu on a wide screen. */
  card?: ReactNode;
  /** null while the records are still on their way. */
  me: Me | null;
  under: string;
  links: readonly Place[];
  find: { label: string; look: (text: string) => Found[]; all?: (text: string) => string };
  news: readonly News[];
  children: ReactNode;
};

const shut = (e: MouseEvent<HTMLElement>) => {
  if ((e.target as HTMLElement).closest("a, button")) e.currentTarget.hidePopover();
};

/** The menu and top bar around every signed-in page, for owners and for admins. */
export function Frame({ home, groups, card, me, under, links, find, news, children }: FrameProps) {
  const path = usePathname();
  const here = (href: string) => ((href === home ? path === home : path.startsWith(href)) ? ("page" as const) : undefined);
  return (
    <div className="app">
      <a className="skip" href="#main">
        Skip to the page
      </a>
      <aside className="side-bar">
        <Link className="brand" href={home} aria-label="10rota, your home page">
          <Logo />
        </Link>
        <nav className="menu" aria-label="Main">
          {groups.map(({ label, places }, i) => (
            <div key={i} className="menu-group">
              {label && <p>{label}</p>}
              {places.map(({ href, label, icon: Icon, tour, waiting, wide }) => (
                <Link key={href} href={href} data-tour={tour} className={wide ? "wide" : undefined} aria-current={here(href)}>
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
            </div>
          ))}
        </nav>
        {card}
      </aside>
      <header className="top-bar">
        <Link className="brand" href={home} aria-label="10rota, your home page">
          <Logo />
        </Link>
        <Finder key={path} {...find} />
        <div className="acts">
          <ThemeButton />
          <button type="button" className="b icon bell" popoverTarget="news" aria-label={news.length ? `What needs you: ${news.length}` : "What needs you"}>
            <Bell />
            {news.length > 0 && <em>{news.length}</em>}
          </button>
          <button type="button" className="me" popoverTarget="me" aria-label="Your account">
            <MyFace me={me} />
            <span>
              <b>{me?.name || under}</b>
              <small>{me?.name ? under : ""}</small>
            </span>
            <ChevronDown />
          </button>
        </div>
      </header>
      <div className="drop" id="news" popover="auto" onClick={shut}>
        <h2>What needs you</h2>
        {news.length ? (
          <ul>
            {news.map((n) => (
              <li key={n.href + n.text}>
                <Link href={n.href}>{n.text}</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="soft-text">Nothing right now.</p>
        )}
      </div>
      <div className="drop" id="me" popover="auto" onClick={shut}>
        <div className="drop-me">
          <MyFace me={me} size={48} />
          <span>
            <b>{me?.name || under}</b>
            <small>{me?.email ?? "Sample shop"}</small>
          </span>
        </div>
        <ul>
          {links.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link href={href} aria-current={here(href)}>
                <Icon />
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <SignOut words={me && !me.email ? "Leave the sample" : "Sign out"} look="plain" />
      </div>
      <main id="main" className="main">
        {children}
      </main>
    </div>
  );
}
