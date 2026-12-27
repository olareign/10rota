"use client";

import { PLATFORMS, PLATFORM_NAME, connected, platformSchema, type Platform, type Workspace } from "@10rota/shared";
import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Brand, Button, useTalk } from "@/components/ui";
import { ask } from "@/lib/ask";

const and = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? ""));

/** Said once, on the page the owner lands on after connecting. */
export function Connected() {
  const found = platformSchema.safeParse(useSearchParams().get("connected"));
  return found.success ? (
    <p className="note" role="status">
      <CircleCheck className="tick" />
      <span>{PLATFORM_NAME[found.data]} is connected.</span>
    </p>
  ) : null;
}

/** The accounts posts can go to: connect, connect again, disconnect. */
export function Accounts({ ws }: { ws: Workspace }) {
  const router = useRouter();
  const { confirm, toast } = useTalk();
  const on = connected(ws);
  const out = PLATFORMS.filter((p) => ws.accounts[p] === "expired");
  const waiting = (p: Platform) => ws.sends.some((s) => s.platform === p && s.status === "waiting");
  const disconnect = async (p: Platform) => {
    const text = waiting(p) ? "Approved posts won’t go there. Posts already out stay where they are." : "Posts already out stay where they are.";
    if (!(await confirm({ title: `Disconnect ${PLATFORM_NAME[p]}?`, text, yes: "Disconnect" }))) return;
    const got = await ask<{ said: string }>(`/me/accounts/${p}/disconnect`, {});
    toast(got.ok ? got.data.said : got.error);
    router.refresh();
  };
  return (
    <section className="card" id="accounts">
      <h2>Accounts</h2>
      {!on.length && !out.length && <p className="soft-text">Connect an account, and {ws.social.name} will post what you approve at the time you see on it.</p>}
      <ul className="accounts">
        {PLATFORMS.map((p) => {
          const state = ws.accounts[p];
          const open = ws.open.includes(p);
          const name = <span className="vh"> {PLATFORM_NAME[p]}</span>;
          return (
            <li key={p}>
              <Brand name={p} size={28} />
              <span>
                <b>{PLATFORM_NAME[p]}</b>
                <small className={state}>{state === "off" ? (open ? "Not connected" : "Opens soon") : `${ws.names[p]}, ${state === "on" ? (open ? "connected" : "resting for now") : "signed out"}`}</small>
              </span>
              {state === "on" ? (
                <Button onClick={() => disconnect(p)}>Disconnect{name}</Button>
              ) : (
                open && (
                  <Link className="b" href={`/app/staff/connect/${p}`}>
                    Connect{name}
                  </Link>
                )
              )}
            </li>
          );
        })}
      </ul>
      {out.length > 0 && (
        <p className="note">
          <span>
            <b>{and(out.map((p) => PLATFORM_NAME[p]))} signed you out.</b> This happens now and then. Connect again and nothing is lost.
            {on.length > 0 && ` Until then, your posts go to ${and(on.map((p) => PLATFORM_NAME[p]))} only.`}
          </span>
        </p>
      )}
      <p className="soft-text small foot">
        {on.length ? "You can disconnect at any time. Posts already out stay where they are." : "You sign in on their own page. We never see your password."}
      </p>
    </section>
  );
}
