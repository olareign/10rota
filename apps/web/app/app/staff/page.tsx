"use client";

import { PLATFORMS, PLATFORM_NAME, type Platform } from "@10rota/shared";
import { Pause, Play } from "lucide-react";
import { HoursForm } from "@/components/app/hours";
import { Head, PageOf } from "@/components/app/page-of";
import { SalesManager } from "@/components/app/sales";
import { LookForm, Staffer } from "@/components/app/staffer";
import { useDo } from "@/components/app/use-do";
import { Brand, Button, useTalk } from "@/components/ui";

export default function Staff() {
  const run = useDo();
  const { confirm } = useTalk();
  const account = async (platform: Platform, on: boolean) => {
    const name = PLATFORM_NAME[platform];
    const ok = await confirm(
      on
        ? { title: `Connect ${name}?`, text: `Soon you’ll sign in on ${name}’s own page. For now we only mark it as connected, and nothing is sent.`, yes: "Connect" }
        : { title: `Disconnect ${name}?`, text: "Approved posts won’t be sent there until you connect it again.", yes: "Disconnect" },
    );
    if (ok) await run({ type: "account.set", platform, on });
  };
  return (
    <PageOf>
      {(ws) => (
        <>
          <Head title="Your staff" text="Who works for you, when, and where they post." />
          <div className="cols trio">
            <div className="stack">
              <section className="card stack">
                <div className="staffer">
                  <Staffer look={ws.social.look} size={84} resting={ws.social.paused} />
                  <span>
                    <h2>{ws.social.name}</h2>
                    <span className="soft-text">Social media manager</span>
                    <span className={`tag ${ws.social.paused ? "warn" : "good"}`}>{ws.social.paused ? "Paused" : "Working"}</span>
                  </span>
                  <Button
                    onClick={async () => {
                      if (ws.social.paused) await run({ type: "staff.pause", paused: false });
                      else if (await confirm({ title: `Pause ${ws.social.name}?`, text: "Nothing new is made or sent until you start again.", yes: "Pause" }))
                        await run({ type: "staff.pause", paused: true });
                    }}
                  >
                    {ws.social.paused ? <Play /> : <Pause />}
                    {ws.social.paused ? "Start" : "Pause"}
                  </Button>
                </div>
                <HoursForm key={JSON.stringify(ws.social.hours)} hours={ws.social.hours} onSave={(hours) => run({ type: "staff.hours", hours })} />
              </section>
            </div>
            <section className="card soft">
              <LookForm key={ws.social.look + ws.social.name} look={ws.social.look} name={ws.social.name} onSave={(look, name) => run({ type: "staff.look", look, name })} />
            </section>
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
