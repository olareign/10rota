"use client";

import { CAPTION_MAX, HOWS, HOW_NAME, captionSchema, placesFor, savedTags, sendTime, sendsOf, tagsIn, withOurs, type How, type Platform, type Post, type Workspace } from "@10rota/shared";
import { Check, Copy, Download, Hash, MessageCircle, Pencil, RefreshCw, RotateCcw, Send, SkipForward } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Brand, Button, Shot, TextArea, useTalk } from "@/components/ui";
import { useHere } from "@/lib/workspace";
import { WhereItGoes, goesSomewhere, inWords } from "./going";
import { Staffer } from "./staffer";
import { useDo } from "./use-do";

/** A post as people will see it, with everything the owner can do to it. Used on Home and on the post's own page. */
export function PostCard({ post, business, staff }: { post: Post; business: Workspace["business"]; staff: Workspace["social"] }) {
  const { ws, now, write, making } = useHere();
  const [asked, setAsked] = useState<{ how: How | null; text: string } | null>(null);
  const [telling, setTelling] = useState<"no" | "yes" | "writing">("no");
  const [trouble, setTrouble] = useState("");
  const ask = async (how: How | null, text: string) => {
    setAsked({ how, text });
    setTrouble("");
    setTelling("writing");
    const got = await write({ type: "change", id: post.id, version: post.version, how, text });
    setTelling("no");
    if (!got.ok) setTrouble(got.error);
  };
  const ours = savedTags(ws);
  const run = useDo();
  const { confirm, toast } = useTalk();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const { id, status, version } = post;
  const sends = sendsOf(ws, id);
  // Once any of it is out, or may be, there is no taking it back.
  const out = sends.some((s) => s.status !== "waiting" && s.status !== "failed");
  const editable = status === "review" || (status === "approved" && !out) || (status === "failed" && !sends.some((s) => s.status === "unsure"));
  const [off, setOff] = useState<Platform[]>([]);
  /** An approved post with nowhere to go can still be sent once an account is connected. */
  const sendable = goesSomewhere(ws, post) && (status === "review" || (status === "approved" && !sends.length));
  const to = placesFor(ws, id).filter((p) => !off.includes(p));
  const when = inWords(sendTime(post, now), now);
  const shown = sends.length ? sends.map((s) => s.platform) : sendable ? to : post.platforms;

  const save = async () => {
    const ok = captionSchema.safeParse(draft);
    if (!ok.success) return setError(ok.error.issues[0]?.message);
    if (await run({ type: "post.edit", id, caption: ok.data })) setDraft(null);
  };
  return (
    <div className="post-box">
      <article className="card post">
      <header>
        <span className="face">{business.name[0]}</span>
        <b>{business.name}</b>
        <span className="brands">
          {shown.map((p) => (
            <Brand key={p} name={p} size={20} />
          ))}
        </span>
      </header>
      <Shot key={post.image} className="shot" src={post.image} alt={post.imageAlt} width={900} height={720} sizes="(max-width: 899px) 95vw, 560px" priority />
      {telling === "writing" ? (
        <Lines />
      ) : draft === null ? (
        <p className="caption" key={post.version}>
          {post.caption}
        </p>
      ) : (
        <TextArea
          label="Words"
          placeholder="Write your post"
          autoFocus
          maxLength={CAPTION_MAX}
          value={draft}
          error={error}
          hint={status === "approved" ? "Saving sends this back for you to approve." : undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(undefined);
          }}
        />
      )}
      {telling === "writing" ? (
        <div className="tell" role="status">
          <div className="who">
            <Staffer look={staff.look} size={44} />
            <b>{staff.name} is writing</b>
          </div>
        </div>
      ) : telling === "yes" ? (
        <Tell staff={staff} onAsk={ask} onCancel={() => setTelling("no")} />
      ) : draft !== null ? (
        <>
          {ours.some((t) => !tagsIn(draft).some((d) => d.toLowerCase() === t.toLowerCase())) && (
            <Button look="bare" className="start" onClick={() => setDraft(withOurs(draft, ours, business.name))}>
              <Hash />
              Add my hashtags
            </Button>
          )}
          <div className="acts pair">
            <Button onClick={() => setDraft(null)}>Cancel</Button>
            <Button look="go" onClick={save}>
              Save
            </Button>
          </div>
        </>
      ) : (
        <>
          {trouble ? (
            <div className="note bad said" role="alert">
              <Staffer look={staff.look} size={40} />
              <span>{trouble}</span>
              {asked && (
                <Button look="bare" onClick={() => ask(asked.how, asked.text)}>
                  Try again
                </Button>
              )}
            </div>
          ) : making === id ? (
            <p className="note said" role="status">
              <Staffer look={staff.look} size={40} />
              <span>{staff.name} is writing this one for your business.</span>
            </p>
          ) : (
            post.change &&
            status === "review" && (
              <div className="note said" role="status">
                <Staffer look={staff.look} size={40} />
                <span>{post.change.note}</span>
                <Button look="bare" onClick={() => run({ type: "post.back", id })}>
                  <RotateCcw />
                  Put it back
                </Button>
              </div>
            )
          )}
          {(status === "review" || sendable) && <WhereItGoes post={post} off={off} onChange={setOff} />}
          <div className="acts pair main-acts">
            {status === "review" && (
              <>
                <Button look="go" data-tour="approve" disabled={sendable && !to.length} onClick={() => run({ type: "post.approve", id, version, ...(sendable && { to }) }, { type: "post.recall", id })}>
                  <Check />
                  {sendable && to.length ? `Approve, send ${when}` : "Approve"}
                </Button>
                {ws.writing ? (
                  <Button
                    onClick={() => {
                      setTrouble("");
                      setTelling("yes");
                    }}
                  >
                    <MessageCircle />
                    Ask {staff.name}
                  </Button>
                ) : (
                  <Button onClick={() => run({ type: "post.another", id })}>
                    <RefreshCw />
                    Try another
                  </Button>
                )}
              </>
            )}
            {status === "failed" && !sends.length && (
              <Button look="go" onClick={() => run({ type: "post.retry", id })}>
                <RefreshCw />
                Try again
              </Button>
            )}
            {status === "approved" && sendable && (
              <Button look="go" disabled={!to.length} onClick={() => run({ type: "post.approve", id, version, to })}>
                <Send />
                Send {when}
              </Button>
            )}
            {(status === "approved" || status === "sent") && !sends.length && (
              <Button look={sendable ? undefined : "go"} onClick={() => run({ type: "post.posted", id })}>
                <Check />
                Mark as posted
              </Button>
            )}
            {editable && (
              <Button
                onClick={() => {
                  setError(undefined);
                  setDraft(post.caption);
                }}
              >
                <Pencil />
                Edit
              </Button>
            )}
            {status === "approved" && !out && (
              <Button onClick={() => run({ type: "post.recall", id })}>
                <RotateCcw />
                Take back
              </Button>
            )}
            {(status === "review" || (status === "failed" && !sends.length)) && (
              <Button
                onClick={async () => {
                  if (await confirm({ title: "Skip this post?", text: "It won’t go out. You can still see it under Posts.", yes: "Skip post" }))
                    await run({ type: "post.skip", id });
                }}
              >
                <SkipForward />
                Skip
              </Button>
            )}
          </div>
          <div className="acts extras">
            <Button
              look="bare"
              onClick={() =>
                navigator.clipboard.writeText(post.caption).then(
                  () => toast("Copied."),
                  () => toast("Your browser didn’t allow that. Select the words instead."),
                )
              }
            >
              <Copy />
              Copy
            </Button>
            <a className="b bare" href={post.image} download={`${post.topic}.jpg`}>
              <Download />
              Save picture
            </a>
          </div>
        </>
      )}
      </article>
    </div>
  );
}

/** Shimmer in the shape of a few lines, where the new words will be. */
export const Lines = () => (
  <div className="lines" aria-hidden="true">
    {[72, 96, 88, 54, 80].map((w) => (
      <i key={w} style={{ width: `${w}%` }} />
    ))}
  </div>
);

/** What the owner wants changed: one tap, their own words, or both. */
function Tell({ staff, onAsk, onCancel }: { staff: Workspace["social"]; onAsk: (how: How | null, text: string) => Promise<void>; onCancel: () => void }) {
  const id = useId();
  const box = useRef<HTMLFormElement>(null);
  const [how, setHow] = useState<How | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  return (
    <form
      ref={box}
      className="tell"
      tabIndex={-1}
      aria-labelledby={id}
      onKeyDown={(e) => e.key === "Escape" && onCancel()}
      onSubmit={(e) => {
        e.preventDefault();
        if (!how && !text.trim()) return setError("Choose one, or say it in your own words");
        void onAsk(how, text.trim());
      }}
    >
      <div className="who">
        <Staffer look={staff.look} size={44} />
        <b id={id}>What should I change?</b>
      </div>
      <div className="picks" role="radiogroup" aria-labelledby={id}>
        {HOWS.map((h) => (
          <label key={h}>
            <input
              type="radio"
              name={id}
              checked={how === h}
              onChange={() => {
                setHow(h);
                setError("");
              }}
            />
            <span>{HOW_NAME[h]}</span>
          </label>
        ))}
      </div>
      <div className="tell-box">
        <input
          aria-label={`Tell ${staff.name} what to change`}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-e` : undefined}
          placeholder="In your own words"
          maxLength={300}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError("");
          }}
        />
        <Button type="submit" look="go">
          <Send />
          Ask
        </Button>
      </div>
      {error && (
        <p className="err" id={`${id}-e`}>
          {error}
        </p>
      )}
      <Button look="bare" className="start" onClick={onCancel}>
        Cancel
      </Button>
    </form>
  );
}

/** Where a post came from, and what it is missing. */
export function PostNotes({ post, staff, own }: { post: Post; staff: string; own: boolean }) {
  return (
    <>
      <section className="card">
        <h2>Why this post</h2>
        <dl className="facts long why">
          <dt>Picture</dt>
          <dd>{own ? "One of your photos" : "A picture we picked"}</dd>
          <dt>Words</dt>
          <dd>{post.by === "staff" ? `What you told ${staff}` : "A ready-made idea"}</dd>
          <dt>Idea</dt>
          <dd>{post.why}</dd>
        </dl>
      </section>
      {post.left && post.status === "review" && (
        <section className="card hire">
          <h2>I left out {post.left.what}</h2>
          <p className="soft-text">{post.left.why}</p>
          <Link className="b" href="/app/business#facts">
            Add it
          </Link>
        </section>
      )}
    </>
  );
}
