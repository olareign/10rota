"use client";

import { ASK_IDEAS } from "@tenrota/shared";
import { Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Head, PageOf } from "@/components/app/page-of";
import { useDo } from "@/components/app/use-do";
import { Art, Button } from "@/components/ui";
import { useWorkspace } from "@/lib/workspace";

export default function Ask() {
  const run = useDo();
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const count = useWorkspace()?.chat.length ?? 0;
  useEffect(() => {
    if (count) end.current?.scrollIntoView({ block: "nearest" });
  }, [count]);
  const ask = (question: string) => {
    if (run({ type: "ask", text: question })) setText("");
  };
  return (
    <PageOf loader="chat">
      {(ws) => (
        <>
          <Head title="Ask" text="Quick answers about your posts, leads and staff." />
          <section className="card chat">
            <ol className="thread" aria-live="polite">
              {ws.chat.length === 0 && (
                <li className="them hello">
                  <Art name="bot-sparkle-24" size={40} />
                  <p>Hello. I’m an AI helper. What would you like to know?</p>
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
                ask(text);
              }}
            >
              <input aria-label="Your question" placeholder="Type a question" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
              <button className="b go icon" aria-label="Send">
                <Send />
              </button>
            </form>
          </section>
        </>
      )}
    </PageOf>
  );
}
