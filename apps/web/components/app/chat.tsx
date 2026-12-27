"use client";

import { ASK_FIRST, ASK_IDEAS, type Post, type Workspace } from "@10rota/shared";
import { MessageCircle, Send, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, PostTag, Shot, useTalk } from "@/components/ui";
import { useHere, useWorkspace } from "@/lib/workspace";
import { Lines } from "./post";
import { Staffer } from "./staffer";
import { useDo } from "./use-do";

/** The conversation with the staff member. Its own page and the small window show the same one. */
export function Chat({ ws }: { ws: Workspace }) {
  const run = useDo();
  const { write } = useHere();
  const { toast } = useTalk();
  const [text, setText] = useState("");
  /** The question on its way, shown at once so nobody wonders whether it was sent. */
  const [asking, setAsking] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const count = ws.chat.at(-1)?.id;
  useEffect(() => {
    if (count || asking) end.current?.scrollIntoView({ block: "nearest" });
  }, [count, asking]);

  const ask = async (question: string) => {
    if (asking || !question.trim()) return;
    setAsking(question);
    setText("");
    let ok: boolean;
    if (ws.writing) {
      const got = await write({ type: "chat", text: question });
      ok = got.ok;
      if (!got.ok) toast(got.error);
    } else ok = await run({ type: "ask", text: question });
    // Nothing typed is ever lost.
    if (!ok) setText((now) => now || question);
    setAsking("");
  };
  const { name, look } = ws.social;
  const last = ws.chat.at(-1);
  const picks = !ws.writing ? ASK_IDEAS : last?.picks.length ? last.picks : ASK_FIRST;
  return (
    <div className="chat">
      <div className="chat-log">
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
        {!asking && (
          <div className="picks">
            {picks.map((q) => (
              <Button key={q} onClick={() => ask(q)}>
                {q}
              </Button>
            ))}
          </div>
        )}
        <div ref={end} />
      </div>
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
    </div>
  );
}

/** The staff member's face in the corner of every page. It opens the chat without leaving what you were doing. */
export function ChatBox() {
  const ws = useWorkspace();
  const path = usePathname();
  /** The page it was opened on, so going to another page closes it. */
  const [openAt, setOpenAt] = useState("");
  const [shown, setShown] = useState(false);
  const face = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLElement>(null);
  if (!ws || path === "/app/ask") return null;
  const { name, look, paused } = ws.social;
  const begun = openAt === path;
  const open = begun && shown;
  const show = () => {
    setOpenAt(path);
    setShown(true);
    requestAnimationFrame(() => box.current?.querySelector("input")?.focus());
  };
  const close = () => {
    setShown(false);
    requestAnimationFrame(() => face.current?.focus());
  };
  return (
    <>
      {/* Closed means hidden, not gone, so an answer on its way and anything half typed are still there. */}
      {begun && (
        <section ref={box} hidden={!open} className="chat-box" role="dialog" aria-label={`Chat with ${name}`} onKeyDown={(e) => e.key === "Escape" && close()}>
          <header>
            <Staffer look={look} size={44} resting={paused} />
            <span>
              <b>{name}</b>
              <small>Your AI social media manager</small>
            </span>
            <Button look="icon" aria-label="Close chat" onClick={close}>
              <X />
            </Button>
          </header>
          <Chat ws={ws} />
        </section>
      )}
      {!open && (
        <button ref={face} type="button" className="chat-open" aria-label={`Chat with ${name}`} onClick={show}>
          <Staffer look={look} size={64} resting={paused} />
          <MessageCircle />
        </button>
      )}
    </>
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
