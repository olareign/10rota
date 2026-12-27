"use client";

import { PLATFORMS, PLATFORM_NAME, WHY_SHORT, connected, placesFor, sendTime, sendsOf, showWhen, whyWords, type Platform, type Post, type Send, type Workspace } from "@10rota/shared";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { Brand, Button, useTalk } from "@/components/ui";
import { useHere } from "@/lib/workspace";
import { useDo } from "./use-do";

/** "tomorrow at 5 PM", to go inside a sentence. */
export const inWords = (iso: string, now: Date) => showWhen(iso, now).replace(/^(Today|Tomorrow|Yesterday)/, (d) => d.toLowerCase()).replace(", ", " at ");
const connectAt = (p: Platform, post: string) => `/app/staff/connect/${p}?post=${post}`;

/** Where this post will go when it is approved. Every account is on until the owner turns one off. */
export function WhereItGoes({ post, off, onChange }: { post: Post; off: readonly Platform[]; onChange: (off: Platform[]) => void }) {
  const { ws, now } = useHere();
  const places = placesFor(ws, post.id);
  const out = PLATFORMS.filter((p) => ws.accounts[p] === "expired" && ws.open.includes(p));
  if (!places.length && !out.length) return null;
  return (
    <fieldset className="going">
      <legend>Where it goes</legend>
      <p className="small soft-text">{showWhen(sendTime(post, now), now)}</p>
      {places.map((p) => (
        <label key={p}>
          <Brand name={p} size={26} />
          <span>
            <b>{PLATFORM_NAME[p]}</b>
            <small>{p === "tiktok" ? "You finish this one in TikTok" : ws.names[p]}</small>
          </span>
          <input type="checkbox" role="switch" checked={!off.includes(p)} onChange={(e) => onChange(e.target.checked ? off.filter((x) => x !== p) : [...off, p])} />
        </label>
      ))}
      {out.map((p) => (
        <div key={p}>
          <Brand name={p} size={26} />
          <span>
            <b>{PLATFORM_NAME[p]}</b>
            <small className="expired">Signed you out</small>
          </span>
          <Link className="b bare" href={connectAt(p, post.id)}>
            Connect<span className="vh"> {PLATFORM_NAME[p]}</span>
          </Link>
        </div>
      ))}
    </fieldset>
  );
}

function standing(s: Send, now: Date) {
  const when = showWhen(s.at ?? s.due, now).replace(/^(Today|Tomorrow|Yesterday)/, (d) => d.toLowerCase());
  switch (s.status) {
    case "waiting":
      return Date.parse(s.due) > now.getTime() ? `Goes out ${inWords(s.due, now)}` : "Going out shortly";
    case "sending":
      return "Going out now";
    case "inbox":
      return "Waiting for you";
    case "unsure":
      return "We’re not sure it went out";
    case "failed":
      return `Not posted. ${s.why ? WHY_SHORT[s.why] : ""}`;
    default:
      return s.mine ? `Posted by you, ${when}` : `Posted ${when}`;
  }
}
const TONE: Partial<Record<Send["status"], string>> = { failed: "expired", unsure: "expired", sent: "on" };

/** What happened to the post in each place. */
export function WhereItIs({ post }: { post: Post }) {
  const { ws, now } = useHere();
  const run = useDo();
  const sends = sendsOf(ws, post.id);
  if (!sends.length || post.status === "review" || post.status === "skipped") return null;
  return (
    <section className="card">
      <h2>Where it is</h2>
      <ul className="accounts" aria-live="polite">
        {sends.map((s) => (
          <li key={s.id}>
            <Brand name={s.platform} size={28} />
            <span>
              <b>{PLATFORM_NAME[s.platform]}</b>
              <small className={TONE[s.status]}>{standing(s, now)}</small>
            </span>
            {s.status === "sent" && s.link && (
              <a className="b bare" href={s.link} target="_blank" rel="noreferrer">
                See it<span className="vh"> on {PLATFORM_NAME[s.platform]}, in a new tab</span>
              </a>
            )}
            {(s.status === "inbox" || s.status === "failed") && <Button onClick={() => run({ type: "post.posted", id: post.id, platform: s.platform })}>I’ve posted it</Button>}
          </li>
        ))}
      </ul>
      {post.status === "failed" && <p className="soft-text small foot">We never post the same thing twice. If we’re not sure it went out, we check first.</p>}
    </section>
  );
}

/** What the owner has to do, above everything else on the post's page. */
export function NeedsYou({ post }: { post: Post }) {
  const { ws } = useHere();
  const run = useDo();
  const { confirm } = useTalk();
  const sends = sendsOf(ws, post.id);
  const { id } = post;
  if (post.status === "sent" && sends.some((s) => s.status === "inbox"))
    return (
      <section className="card needs">
        <Brand name="tiktok" size={36} />
        <div>
          <h2>One tap left on TikTok</h2>
          <p>Your post is in your TikTok inbox. Choose who sees it, then tap Post. TikTok asks you to do this part yourself.</p>
        </div>
        <a className="b go" href="https://www.tiktok.com/" target="_blank" rel="noreferrer">
          Open TikTok
          <ExternalLink />
        </a>
      </section>
    );
  if (post.status !== "failed") return null;
  const leave = async () => {
    if (await confirm({ title: "Leave this one?", text: "It won’t be sent to the places it missed. Posts already out stay where they are.", yes: "Leave it" })) await run({ type: "post.skip", id });
  };
  const stuck = sends.filter((s) => s.status === "failed" || s.status === "unsure");
  return stuck.map((s, i) => {
    const p = s.platform;
    const { title, text, fix } = whyWords(s.why ?? "refused", p);
    const again = () => run({ type: "post.retry", id, platform: p });
    // Connecting is only the answer while it is still signed out.
    const connect = ws.accounts[p] !== "on";
    return (
      <section className="card needs" key={s.id}>
        <Brand name={p} size={36} />
        <div>
          <h2>{title}</h2>
          <p>{text}</p>
        </div>
        <div className="acts pair">
          {s.status === "unsure" ? (
            <>
              <Button look="go" onClick={() => run({ type: "post.posted", id, platform: p })}>
                Yes, it’s there
              </Button>
              <Button
                onClick={async () => {
                  if (await confirm({ title: `Send it to ${PLATFORM_NAME[p]} again?`, text: `Do this only if you’ve looked on ${PLATFORM_NAME[p]} and it isn’t there.`, yes: "Send it" })) await again();
                }}
              >
                No, send it
              </Button>
            </>
          ) : connect ? (
            <Link className="b go" href={connectAt(p, id)}>
              Connect again
            </Link>
          ) : fix !== "edit" ? (
            <Button look="go" onClick={again}>
              {s.why === "late" ? "Send it now" : "Try again"}
            </Button>
          ) : null}
          {i === stuck.length - 1 && <Button onClick={leave}>Leave it</Button>}
        </div>
      </section>
    );
  });
}

/** Whether approving will send it somewhere, or leave it with the owner to share. */
export const goesSomewhere = (ws: Workspace, post: Post) => connected(ws).length > 0 && placesFor(ws, post.id).length > 0;
