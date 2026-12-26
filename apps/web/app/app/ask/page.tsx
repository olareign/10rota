"use client";

import { ASK_IDEAS } from "@10rota/shared";
import { Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Head, PageOf } from "@/components/app/page-of";
import { Staffer } from "@/components/app/staffer";
import { useDo } from "@/components/app/use-do";
import { Button } from "@/components/ui";
import { useWorkspace } from "@/lib/workspace";

export default function Ask() {
  const run = useDo();
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const count = useWorkspace()?.chat.at(-1)?.id;
  useEffect(() => {
    if (count) end.current?.scrollIntoView({ block: "nearest" });
  }, [count]);
  const [busy, setBusy] = useState(false);
  const ask = async (question: string) => {
    if (busy) return;
    setBusy(true);
    if (await run({ type: "ask", text: question })) setText("");
    setBusy(false);
  };
  return (
    <PageOf>
      {(ws) => (
        <>
          <Head title="Ask" text="Quick answers about your posts, leads and staff." />
          <section className="card chat">
            <ol className="thread" aria-live="polite">
              {ws.chat.length === 0 && (
                <li className="them hello">
                  <Staffer look={ws.social.look} size={52} />
                  <p>Hello, I’m {ws.social.name}. I’m AI. What would you like to know?</p>
                </li>
              )}
              {ws.chat.map((m) => (
                <li key={m.id} className={m.from === "you" ? "you" : "them"}>
                  <p>{m.text}</p>
                </li>
              ))}
            </ol>
            <div ref={end} />
            <div className="picks">
              {ASK_IDEAS.map((q) => (
                <Button key={q} onClick={() => ask(q)}>
                  {q}
                </Button>
              ))}
            </div>
            <form
              className="field asker"
              onSubmit={(e) => {
                e.preventDefault();
                void ask(text);
              }}
            >
              <input aria-label="Your question" placeholder="Type a question" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
              <Button type="submit" look="go" className="icon" aria-label="Send" busy={busy}>
                <Send />
              </Button>
            </form>
          </section>
        </>
      )}
    </PageOf>
  );
}
