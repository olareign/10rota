"use client";

import { PLATFORMS, PLATFORM_NAME, showClock, showDays, type Platform, type Workspace } from "@10rota/shared";
import { Pause, Pencil, Play } from "lucide-react";
import { useState } from "react";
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
          <Head title="Your staff" />
          <Profile ws={ws} />
          <div className="cols even level">
            <section className="card stack">
              <h2>Working week</h2>
              <HoursForm key={JSON.stringify(ws.social.hours)} hours={ws.social.hours} onSave={(hours) => run({ type: "staff.hours", hours })} />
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

/** Who they are, across the top. Choosing another face or name opens in the same place. */
function Profile({ ws }: { ws: Workspace }) {
  const run = useDo();
  const { confirm } = useTalk();
  const [edit, setEdit] = useState(false);
  const { look, name, paused, hours } = ws.social;
  if (edit)
    return (
      <section className="card">
        <LookForm look={look} name={name} onSave={async (look, name) => (await run({ type: "staff.look", look, name })) && setEdit(false)} onCancel={() => setEdit(false)} />
      </section>
    );
  return (
    <section className="card staffer profile">
      <Staffer look={look} size={112} resting={paused} />
      <span>
        <h2>{name}</h2>
        <span className="soft-text">Social media manager</span>
        <span>
          <span className={`tag ${paused ? "warn" : "good"}`}>{paused ? "Paused" : "Working"}</span>
          <span className="small soft-text">{`${showDays(hours.days)}, ${showClock(hours.start)} to ${showClock(hours.end)}`}</span>
        </span>
      </span>
      <div className="acts pair">
        <Button onClick={() => setEdit(true)}>
          <Pencil />
          Edit
        </Button>
        <Button
          onClick={async () => {
            if (paused) await run({ type: "staff.pause", paused: false });
            else if (await confirm({ title: `Pause ${name}?`, text: "Nothing new is made or sent until you start again.", yes: "Pause" })) await run({ type: "staff.pause", paused: true });
          }}
        >
          {paused ? <Play /> : <Pause />}
          {paused ? "Start" : "Pause"}
        </Button>
      </div>
    </section>
  );
}
