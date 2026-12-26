"use client";

import { PLATFORMS, PLATFORM_NAME, type Platform } from "@tenrota/shared";
import { Pause, Play } from "lucide-react";
import { HoursForm } from "@/components/app/hours";
import { Head, PageOf } from "@/components/app/page-of";
import { SalesManager } from "@/components/app/sales";
import { useDo } from "@/components/app/use-do";
import { Art, Brand, Button, useTalk } from "@/components/ui";

export default function Staff() {
  const run = useDo();
  const { confirm } = useTalk();
  const account = async (platform: Platform, on: boolean) => {
    const name = PLATFORM_NAME[platform];
    const ok = await confirm(
      on
        ? { title: `Connect ${name}?`, text: `When Tenrota is live you’ll sign in on ${name}’s own page. In this preview we only mark it as connected.`, yes: "Connect" }
        : { title: `Disconnect ${name}?`, text: "Approved posts won’t be sent there until you connect it again.", yes: "Disconnect" },
    );
    if (ok) run({ type: "account.set", platform, on });
  };
  return (
    <PageOf loader="form">
      {(ws) => (
        <>
          <Head title="Staff" />
          <div className="cols">
            <div className="stack">
              <section className="card stack">
                <div className="staffer">
                  <Art name="megaphone-loud-32" size={48} />
                  <span>
                    <h2>Social media manager</h2>
                    <span className={`tag ${ws.social.paused ? "warn" : "good"}`}>{ws.social.paused ? "Paused" : "Working"}</span>
                  </span>
                  <Button
                    onClick={async () => {
                      if (ws.social.paused) run({ type: "staff.pause", paused: false });
                      else if (await confirm({ title: "Pause your social media manager?", text: "Nothing new is made or sent until you start again.", yes: "Pause" }))
                        run({ type: "staff.pause", paused: true });
                    }}
                  >
                    {ws.social.paused ? <Play /> : <Pause />}
                    {ws.social.paused ? "Start" : "Pause"}
                  </Button>
                </div>
                <HoursForm key={JSON.stringify(ws.social.hours)} hours={ws.social.hours} onSave={(hours) => run({ type: "staff.hours", hours })} />
              </section>
            </div>
            <div className="stack soft">
              <section className="card">
                <h2>Accounts</h2>
                <ul className="accounts">
                  {PLATFORMS.map((p) => {
                    const state = ws.accounts[p];
                    return (
                      <li key={p}>
                        <Brand name={p} size={28} />
                        <span>
                          <b>{PLATFORM_NAME[p]}</b>
                          <small className={state}>{state === "on" ? "Connected" : state === "expired" ? "Signed out" : "Not connected"}</small>
                        </span>
                        <Button onClick={() => account(p, state !== "on")}>{state === "on" ? "Disconnect" : "Connect"}</Button>
                      </li>
                    );
                  })}
                </ul>
              </section>
              <SalesManager ws={ws} />
            </div>
          </div>
        </>
      )}
    </PageOf>
  );
}
