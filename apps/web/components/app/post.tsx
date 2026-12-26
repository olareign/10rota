"use client";

import { CAPTION_MAX, captionSchema, type Post, type Workspace } from "@10rota/shared";
import { Check, Copy, Download, Pencil, RefreshCw, RotateCcw, SkipForward } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { Brand, Button, TextArea, useTalk } from "@/components/ui";
import { useDo } from "./use-do";

/** A post as people will see it, with everything the owner can do to it. Used on Home and on the post's own page. */
export function PostCard({ post, business }: { post: Post; business: Workspace["business"] }) {
  const run = useDo();
  const { confirm, toast } = useTalk();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const { id, status, version } = post;
  const editable = status === "review" || status === "approved" || status === "failed";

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
          {post.platforms.map((p) => (
            <Brand key={p} name={p} size={20} />
          ))}
        </span>
      </header>
      <Image key={post.image} className="shot" src={post.image} alt={post.imageAlt} width={900} height={720} sizes="(max-width: 899px) 95vw, 560px" priority />
      {draft === null ? (
        <p className="caption">{post.caption}</p>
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
      {draft !== null ? (
        <div className="acts pair">
          <Button onClick={() => setDraft(null)}>Cancel</Button>
          <Button look="go" onClick={save}>
            Save
          </Button>
        </div>
      ) : (
        <>
          <div className="acts pair main-acts">
            {status === "review" && (
              <>
                <Button look="go" data-tour="approve" onClick={() => run({ type: "post.approve", id, version }, { type: "post.recall", id })}>
                  <Check />
                  Approve
                </Button>
                <Button onClick={() => run({ type: "post.another", id })}>
                  <RefreshCw />
                  Try another
                </Button>
              </>
            )}
            {status === "failed" && (
              <Button look="go" onClick={() => run({ type: "post.retry", id })}>
                <RefreshCw />
                Try again
              </Button>
            )}
            {(status === "approved" || status === "sent") && (
              <Button look="go" onClick={() => run({ type: "post.posted", id })}>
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
            {status === "approved" && (
              <Button onClick={() => run({ type: "post.recall", id })}>
                <RotateCcw />
                Take back
              </Button>
            )}
            {(status === "review" || status === "failed") && (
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
