"use client";

import { ASK_FIRST, ASK_IDEAS, type Post } from "@10rota/shared";
import { Send } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Head, PageOf } from "@/components/app/page-of";
import { Lines } from "@/components/app/post";
import { Staffer } from "@/components/app/staffer";
import { useDo } from "@/components/app/use-do";
import { Button, PostTag, Shot, useTalk } from "@/components/ui";
import { useHere, useWorkspace } from "@/lib/workspace";

export default function Ask() {
  const run = useDo();
  const { write } = useHere();
  const { toast } = useTalk();
  const ws = useWorkspace();
  const [text, setText] = useState("");
  /** The question on its way, shown at once so nobody wonders whether it was sent. */
  const [asking, setAsking] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const count = ws?.chat.at(-1)?.id;
  useEffect(() => {
    if (count || asking) end.current?.scrollIntoView({ block: "nearest" });
  }, [count, asking]);

  const ask = async (question: string) => {
    if (asking || !question.trim()) return;
    setAsking(question);
    setText("");
    let ok: boolean;
    if (ws?.writing) {
      const got = await write({ type: "chat", text: question });
      ok = got.ok;
      if (!got.ok) toast(got.error);
    } else ok = await run({ type: "ask", text: question });
    // Nothing typed is ever lost.
    if (!ok) setText((now) => now || question);
    setAsking("");
  };
  return (
    <PageOf>
      {(ws) => {
        const { name, look } = ws.social;
        const last = ws.chat.at(-1);
        const picks = !ws.writing ? ASK_IDEAS : last?.picks.length ? last.picks : ASK_FIRST;
        return (
          <>
            <Head title={`Ask ${name}`} />
            <section className="card chat">
              <ol className="thread" aria-live="polite">
                {ws.chat.length === 0 && (
                  <li className="them hello">
                    <Staffer look={look} size={52} />
                    <p>
                      Hello, I’m {name}. I’m AI. {ws.writing ? "Ask me anything, or tell me what to post." : "What would you like to know?"}
                    </p>
                  </li>
                )}
                {ws.chat.map((m) => {
                  const post = m.post && ws.posts.find((p) => p.id === m.post);
                  return (
                    <li key={m.id} className={m.from === "you" ? "you" : "them"}>
                      <p>{m.text}</p>
                      {post && <Made post={post} />}
                    </li>
                  );
                })}
                {asking && (
                  <>
                    <li className="you">
                      <p>{asking}</p>
                    </li>
                    <li className="them">
                      <span className="vh">{name} is writing</span>
                      <Lines />
                    </li>
                  </>
                )}
              </ol>
              <div ref={end} />
              {!asking && (
                <div className="picks">
                  {picks.map((q) => (
                    <Button key={q} onClick={() => ask(q)}>
                      {q}
                    </Button>
                  ))}
                </div>
              )}
              <form
                className="field asker"
                onSubmit={(e) => {
                  e.preventDefault();
                  void ask(text);
                }}
              >
                <input aria-label="Your message" placeholder={ws.writing ? "Make a post about…" : "Type a question"} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
                <Button type="submit" look="go" className="icon" aria-label="Send" busy={!!asking}>
                  <Send />
                </Button>
              </form>
            </section>
          </>
        );
      }}
    </PageOf>
  );
}

/** A post made in the chat. Its tag follows the real post, so it stays true later. */
const Made = ({ post }: { post: Post }) => (
  <Link className="new-post" href={`/app/posts/${post.id}`}>
    <Shot src={post.image} alt={post.imageAlt} width={216} height={256} />
    <span>
      <PostTag status={post.status} />
      <b>{post.topic}</b>
      <span className="soft-text small clamp">{post.caption}</span>
      <b className="open">Open post</b>
    </span>
  </Link>
);
