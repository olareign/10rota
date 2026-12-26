"use client";

import { PLATFORM_NAME, canMoveLead, replySchema, showTimeLeft, showWhen, type Lead, type LeadStatus } from "@tenrota/shared";
import { Send } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Gone } from "@/components/app/gone";
import { Head, PageOf } from "@/components/app/page-of";
import { SalesManager } from "@/components/app/sales";
import { useDo } from "@/components/app/use-do";
import { Brand, Button, LeadTag, TextArea, useTalk } from "@/components/ui";

const MOVES: [LeadStatus, string][] = [
  ["won", "They bought"],
  ["lost", "They didn’t buy"],
  ["contacted", "Open it again"],
  ["not_a_lead", "Not a lead"],
  ["new", "It is a lead"],
];

function Reply({ lead }: { lead: Lead }) {
  const run = useDo();
  const { confirm } = useTalk();
  const [text, setText] = useState(lead.reply);
  const [error, setError] = useState<string>();
  return (
    <div className="stack">
      <TextArea
        label="Your reply"
        placeholder={`Write to ${lead.name}`}
        maxLength={1000}
        value={text}
        error={error}
        onChange={(e) => {
          setText(e.target.value);
          setError(undefined);
        }}
      />
      <Button
        look="go"
        onClick={async () => {
          const ok = replySchema.safeParse(text);
          if (!ok.success) return setError(ok.error.issues[0]?.message);
          if (await confirm({ title: `Send this to ${lead.name}?`, text: ok.data, yes: "Send reply" }))
            if (run({ type: "lead.reply", id: lead.id, text: ok.data })) setText("");
        }}
      >
        <Send />
        Send reply
      </Button>
    </div>
  );
}

export default function LeadPage() {
  const { id } = useParams<{ id: string }>();
  const run = useDo();
  return (
    <PageOf loader="detail">
      {(ws, now) => {
        const lead = ws.leads.find((l) => l.id === id);
        if (!lead) return <Gone what="lead" href="/app/leads" />;
        const open = lead.status === "new" || lead.status === "contacted";
        const inTime = Date.parse(lead.replyBy) > now.getTime();
        return (
          <>
            <Head title={lead.name} text={lead.product} back={{ href: "/app/leads", label: "Leads" }} />
            <div className="cols">
              <section className="card stack">
                <div className="who">
                  <span className="face">
                    {lead.name[0]}
                    <Brand name={lead.platform} size={22} />
                  </span>
                  <span>
                    <b>{PLATFORM_NAME[lead.platform]}</b>
                    <small>{open ? showTimeLeft(lead.replyBy, now) : showWhen(lead.at, now)}</small>
                  </span>
                  <LeadTag status={lead.status} />
                </div>
                <ol className="thread">
                  {lead.talk.map((t, i) => (
                    <li key={i} className={t.from}>
                      <p>{t.text}</p>
                      <small>
                        {t.from === "you" ? "You" : lead.name}, {showWhen(t.at, now)}
                      </small>
                    </li>
                  ))}
                </ol>
                {open && inTime && <Reply key={lead.id} lead={lead} />}
                {open && !inTime && <p className="note">{PLATFORM_NAME[lead.platform]} only allows replies for 24 hours. If they write again, you can answer.</p>}
              </section>
              <div className="stack soft">
                <section className="card stack">
                  <div>
                    <h2>Why this is a lead</h2>
                    <p className="soft-text">{lead.why}</p>
                  </div>
                  <div className="acts pair">
                    {MOVES.filter(([to]) => canMoveLead(lead.status, to) && !(lead.status === "new" && to === "contacted")).map(([to, label]) => (
                      <Button key={to} onClick={() => run({ type: "lead.move", id: lead.id, to })}>
                        {label}
                      </Button>
                    ))}
                  </div>
                </section>
                <SalesManager ws={ws} />
              </div>
            </div>
          </>
        );
      }}
    </PageOf>
  );
}
