"use client";

import { House, Image as Picture, MessageCircle, Store, UserRound, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Art, Button, useTalk } from "@/components/ui";
import { useHere, useWorkspace } from "@/lib/workspace";
import { Frame } from "./frame";
import { useSample } from "./sample";
import { SignOut } from "./sign-out";
import { Tour } from "./tour";

/** Also drawn while the records load, so the menu is there from the first moment. */
export function Shell({ children }: { children: ReactNode }) {
  const ws = useWorkspace();
  return (
    <Frame
      places={[
        { href: "/app", label: "Home", icon: House, tour: "home" },
        { href: "/app/posts", label: "Posts", icon: Picture, tour: "posts", waiting: ws?.posts.filter((p) => p.status === "review").length },
        { href: "/app/leads", label: "Leads", icon: Users, tour: "leads", waiting: ws?.leads.filter((l) => l.status === "new").length },
        { href: "/app/staff", label: "Staff", icon: UserRound, tour: "staff" },
        { href: "/app/ask", label: "Ask", icon: MessageCircle, tour: "ask" },
      ]}
      right={
        <Link className="b icon" href="/app/business" aria-label="Your business">
          <Store />
        </Link>
      }
    >
      {ws && <Preview />}
      {children}
    </Frame>
  );
}

function Preview() {
  const { ws, send } = useHere();
  const home = usePathname() === "/app";
  const { confirm } = useTalk();
  const again = useSample();
  const [tour, setTour] = useState<"first" | "again" | "done">("first");
  return (
    <>
      <div className="preview">
        <p>{ws.demo ? "Sample shop. The people are made up and nothing is sent." : "Preview. Nothing is sent to your accounts yet."}</p>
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
      {ws.stopped && (
        <p className="note bad stopped">
          <Art name="clock-alarm-48" size={22} />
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
