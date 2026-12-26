"use client";

import { House, Image as Picture, MessageCircle, Store, UserRound, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Button, Logo, ThemeButton, useTalk } from "@/components/ui";
import { leave, send, startDemo, useWorkspace } from "@/lib/workspace";
import { Tour } from "./tour";

const NAV = [
  { href: "/app", label: "Home", icon: House, tour: "home" },
  { href: "/app/posts", label: "Posts", icon: Picture, tour: "posts" },
  { href: "/app/leads", label: "Leads", icon: Users, tour: "leads" },
  { href: "/app/staff", label: "Staff", icon: UserRound, tour: "staff" },
  { href: "/app/ask", label: "Ask", icon: MessageCircle, tour: "ask" },
] as const;

export function Shell({ children }: { children: ReactNode }) {
  const ws = useWorkspace();
  const path = usePathname();
  const router = useRouter();
  const { confirm } = useTalk();
  const [replay, setReplay] = useState(false);

  useEffect(() => {
    if (ws === null) router.replace("/start");
  }, [ws, router]);

  const waiting: Record<string, number> = {
    Posts: ws?.posts.filter((p) => p.status === "review").length ?? 0,
    Leads: ws?.leads.filter((l) => l.status === "new").length ?? 0,
  };
  const home = path === "/app";
  return (
    <div className="app">
      <a className="skip" href="#main">
        Skip to the page
      </a>
      <header className="bar">
        <Link href="/app" aria-label="10rota, your home page">
          <Logo />
        </Link>
        <div className="acts">
          <ThemeButton />
          <Link className="b icon" href="/app/business" aria-label="Your business">
            <Store />
          </Link>
        </div>
      </header>
      <nav className="menu" aria-label="Main">
        {NAV.map(({ href, label, icon: Icon, tour }) => {
          const here = href === "/app" ? home : path.startsWith(href);
          return (
            <Link key={href} href={href} data-tour={tour} aria-current={here ? "page" : undefined}>
              <Icon />
              <span>{label}</span>
              {!!waiting[label] && (
                <em>
                  {waiting[label]}
                  <span className="vh"> waiting</span>
                </em>
              )}
            </Link>
          );
        })}
      </nav>
      <main id="main" className="main">
        {ws && (
          <div className="preview">
            <p>
              {ws.demo ? "Sample shop. The people are made up and nothing is sent." : "Preview. Your work is kept on this device and nothing is sent yet."}
            </p>
            <div>
              {home && (
                <Button look="bare" onClick={() => setReplay(true)}>
                  Show me around
                </Button>
              )}
              {ws.demo && (
                <Button
                  look="bare"
                  onClick={async () => {
                    if (await confirm({ title: "Start the sample again?", text: "Everything goes back to how it was at the beginning.", yes: "Start again" })) startDemo();
                  }}
                >
                  Start again
                </Button>
              )}
              <Button
                look="bare"
                onClick={async () => {
                  if (!ws.demo && !(await confirm({ title: `Remove ${ws.business.name}?`, text: "Your posts and leads on this device will be gone. This can’t be undone.", yes: "Remove" }))) return;
                  router.push("/");
                  leave();
                }}
              >
                {ws.demo ? "Leave" : "Remove"}
              </Button>
            </div>
          </div>
        )}
        {children}
      </main>
      <Tour
        open={!!ws && home && (replay || !ws.tourSeen)}
        onClose={() => {
          setReplay(false);
          send({ type: "tour.seen" });
        }}
      />
    </div>
  );
}
