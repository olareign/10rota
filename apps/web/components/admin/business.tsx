"use client";

import type { AdminAction, BusinessDetail } from "@10rota/shared";
import { useState } from "react";
import { Button, Input, useTalk } from "@/components/ui";
import { changeBusiness } from "@/lib/actions";

/** Everything an admin can do to one business. Each one is written in the history. */
export function BusinessActions({ b }: { b: BusinessDetail }) {
  const { confirm, toast } = useTalk();
  const [free, setFree] = useState(String(b.freePosts));
  const [link, setLink] = useState("");
  const run = async (action: AdminAction) => {
    const got = await changeBusiness(b.id, action).catch(() => null);
    toast(got ? (got.ok ? got.data.said : got.error) : "We couldn’t reach 10rota. Check your connection and try again.");
    return got?.ok ? got.data : null;
  };
  const first = async (title: string, text: string, yes: string, action: AdminAction) => ((await confirm({ title, text, yes })) ? run(action) : null);
  const copy = (text: string) =>
    navigator.clipboard.writeText(text).then(
      () => toast("Copied."),
      () => toast("Your browser didn’t allow that. Select the link instead."),
    );
  if (b.removed) return <p className="note">This business was removed. Its records are kept, and nobody can sign in to it.</p>;
  return (
    <>
      <section className="card stack">
        <h2>Free posts</h2>
        <div className="link-box">
          <Input label="How many they get" placeholder="3" inputMode="numeric" maxLength={3} value={free} onChange={(e) => setFree(e.target.value.replace(/\D/g, ""))} />
          <Button
            disabled={!free || +free === b.freePosts || +free > 100}
            onClick={() => first(`Give ${b.name} ${free} free posts?`, `They have ${b.freePosts} now and have used ${b.approved}.`, "Change", { type: "free_posts", value: +free })}
          >
            Save
          </Button>
        </div>
      </section>
      {b.waitingSince && (
        <section className="card stack">
          <h2>Sales manager</h2>
          <p className="soft-text">{b.contacted ? "Contacted about the waiting list." : "Waiting to hear from us."}</p>
          {!b.contacted && <Button onClick={() => run({ type: "contacted" })}>Mark as contacted</Button>}
        </section>
      )}
      {!b.confirmed && (
        <section className="card stack">
          <h2>Email</h2>
          <p className="soft-text">They haven’t confirmed {b.email} yet, so they can’t approve posts.</p>
          <Button onClick={() => run({ type: "confirm_email" })}>Send a new code</Button>
        </section>
      )}
      <section className="card stack">
        <h2>Password</h2>
        <p className="soft-text">{b.forgotPassword ? "They asked for a new password. " : ""}Make a link and send it to {b.email} yourself. It works once, for 24 hours.</p>
        {link && (
          <div className="link-box">
            <Input label="Link to send" placeholder="" readOnly value={link} onFocus={(e) => e.target.select()} />
            <Button onClick={() => copy(link)}>Copy</Button>
          </div>
        )}
        <Button
          onClick={async () => {
            const got = await first("Make a new password link?", `Only send it to ${b.email}. Any earlier link stops working.`, "Make link", { type: "password_link" });
            if (got?.link) setLink(got.link);
          }}
        >
          Make a password link
        </Button>
      </section>
      <section className="card stack">
        <h2>Account</h2>
        <div className="acts pair">
          {b.stopped ? (
            <Button onClick={() => first(`Start ${b.name} again?`, "They’ll be able to make changes again.", "Start again", { type: "open" })}>Start again</Button>
          ) : (
            <Button onClick={() => first(`Stop ${b.name}?`, "They can still sign in and read everything, but can’t change anything.", "Stop account", { type: "stop" })}>Stop account</Button>
          )}
          <Button onClick={() => first(`Remove ${b.name}?`, "They’re signed out at once and can’t sign in again. Their records are kept.", "Remove", { type: "remove" })}>Remove</Button>
        </div>
      </section>
    </>
  );
}
