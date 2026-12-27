"use client";

import { PLATFORMS, PLATFORM_NAME, connected } from "@10rota/shared";
import { CircleUserRound, House, Image as Picture, MessageCircle, Store, UserRound, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button, postLabel, useTalk } from "@/components/ui";
import { useHere, useMe, useWorkspace } from "@/lib/workspace";
import { ChatBox } from "./chat";
import type { Found } from "./finder";
import { Frame, type News } from "./frame";
import { useSample } from "./sample";
import { SignOut } from "./sign-out";
import { Staffer } from "./staffer";
import { Tour } from "./tour";

const PAGES: Found[] = [
  { href: "/app", label: "Home", small: "Page" },
  { href: "/app/posts", label: "Posts", small: "Page" },
  { href: "/app/leads", label: "Leads", small: "Page" },
  { href: "/app/staff", label: "Staff, hours and accounts", small: "Page" },
  { href: "/app/ask", label: "Ask", small: "Page" },
  { href: "/app/business", label: "Your business, facts and photos", small: "Page" },
  { href: "/app/account", label: "Your account and password", small: "Page" },
];
const LINKS = [
  { href: "/app/account", label: "Account", icon: CircleUserRound },
  { href: "/app/business", label: "Business", icon: Store },
];
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Also drawn while the records load, so the menu is there from the first moment. */
export function Shell({ children }: { children: ReactNode }) {
  const ws = useWorkspace();
  const me = useMe();
  const waiting = ws?.posts.filter((p) => p.status === "review").length ?? 0;
  const fresh = ws?.leads.filter((l) => l.status === "new").length ?? 0;
  const failed = ws?.posts.filter((p) => p.status === "failed") ?? [];
  const news: News[] = [
    ...(me && !me.confirmed ? [{ href: "/confirm", text: "Confirm your email" }] : []),
    ...failed.map((p) => ({ href: `/app/posts/${p.id}`, text: `“${p.topic}” needs a look` })),
    ...(ws ? PLATFORMS.filter((p) => ws.accounts[p] === "expired").map((p) => ({ href: "/app/staff#accounts", text: `${PLATFORM_NAME[p]} has signed you out` })) : []),
    ...(ws?.posts.filter((p) => p.status === "sent").map((p) => ({ href: `/app/posts/${p.id}`, text: `“${p.topic}” has one tap left` })) ?? []),
    ...(waiting ? [{ href: "/app/posts", text: `${count(waiting, "post is", "posts are")} waiting for you to check` }] : []),
    ...(fresh ? [{ href: "/app/leads", text: `${count(fresh, "new lead", "new leads")} to answer` }] : []),
  ];
  const duty = ws?.social.paused ? "Taking a break" : waiting ? "Waiting for you" : "On the job";
  const look = (text: string): Found[] => {
    const has = (...words: string[]) => words.join(" ").toLowerCase().includes(text.toLowerCase());
    return [
      ...PAGES.filter((p) => has(p.label)),
      ...(ws?.posts.filter((p) => has(p.topic, p.caption)).map((p) => ({ href: `/app/posts/${p.id}`, label: p.topic, small: `Post, ${postLabel(p.status).toLowerCase()}` })) ?? []),
      ...(ws?.leads.filter((l) => has(l.name, l.product)).map((l) => ({ href: `/app/leads/${l.id}`, label: l.name, small: `Lead, ${l.product}` })) ?? []),
    ];
  };
  return (
    <Frame
      home="/app"
      me={me}
      under={ws?.business.name ?? ""}
      links={LINKS}
      news={news}
      find={{ label: "Search posts and leads", look }}
      groups={[
        [
          { href: "/app", label: "Home", icon: House },
          { href: "/app/posts", label: "Posts", icon: Picture, tour: "posts", waiting },
          { href: "/app/leads", label: "Leads", icon: Users, tour: "leads", waiting: fresh },
          { href: "/app/staff", label: "Staff", icon: UserRound, tour: "staff" },
          { href: "/app/ask", label: "Ask", icon: MessageCircle, tour: "ask" },
        ],
        LINKS.map((l) => ({ ...l, wide: true })).reverse(),
      ]}
      card={
        ws && (
          <Link className="on-duty" href="/app/staff" aria-label={`${ws.social.name}: ${duty}`}>
            <Staffer look={ws.social.look} size={52} resting={ws.social.paused} />
            <span>
              <b>{ws.social.name}</b>
              <small>{duty}</small>
            </span>
          </Link>
        )
      }
    >
      {ws && <Preview />}
      {children}
      <ChatBox />
    </Frame>
  );
}

function Preview() {
  const { ws, me, send } = useHere();
  const home = usePathname() === "/app";
  const { confirm } = useTalk();
  const again = useSample();
  const [tour, setTour] = useState<"first" | "again" | "done">("first");
  // Said until there is somewhere a post can really go.
  const words = ws.demo ? "Sample shop. The people are made up and nothing is sent." : ws.open.length || connected(ws).length ? "" : "Preview. Nothing is sent to your accounts yet.";
  return (
    <>
      {(words || home) && (
      <div className="preview">
        <p>{words}</p>
        <div>
          {home && (
            <Button look="bare" onClick={() => setTour("again")}>
              Show me around
            </Button>
          )}
          {ws.demo && (
            <>
              <Button
                look="bare"
                onClick={async () => {
                  if (await confirm({ title: "Start the sample again?", text: "Everything goes back to how it was at the beginning.", yes: "Start again" })) await again();
                }}
              >
                Start again
              </Button>
              <SignOut words="Leave" look="bare" />
            </>
          )}
        </div>
      </div>
      )}
      {!me.confirmed && (
        <div className="note stopped">
          <span>
            Confirm your email to start approving posts.{" "}
            <Link className="link" href="/confirm">
              Enter the code
            </Link>
          </span>
        </div>
      )}
      {ws.stopped && (
        <p className="note bad stopped">
          <span>This account is stopped. You can read everything here, but nothing can be changed. Please contact 10rota.</span>
        </p>
      )}
      <Tour
        open={home && (tour === "again" || (tour === "first" && !ws.tourSeen))}
        onClose={() => {
          setTour("done");
          // If this doesn't get through, the only cost is seeing the walkthrough once more.
          if (!ws.tourSeen) void send({ type: "tour.seen" });
        }}
      />
    </>
  );
}
