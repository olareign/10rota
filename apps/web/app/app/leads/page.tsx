"use client";

import { LEAD_STATUSES, showTimeLeft, showWhen, type Lead } from "@tenrota/shared";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { List } from "@/components/app/list";
import { Head, PageOf } from "@/components/app/page-of";
import { Art, Brand, LEAD_LABEL, LeadTag } from "@/components/ui";

const FILTERS = LEAD_STATUSES.map((s) => ({ label: LEAD_LABEL[s], keep: (l: Lead) => l.status === s }));
const SORTS = [
  { label: "Newest first", by: (a: Lead, b: Lead) => b.at.localeCompare(a.at) },
  { label: "Least time left", by: (a: Lead, b: Lead) => a.replyBy.localeCompare(b.replyBy) },
  { label: "By name", by: (a: Lead, b: Lead) => a.name.localeCompare(b.name) },
];

export default function Leads() {
  return (
    <PageOf loader="list">
      {(ws, now) => (
        <>
          <Head title="Leads" />
          <List
            what="leads"
            items={ws.leads}
            words={(l) => `${l.name} ${l.product} ${l.talk.map((t) => t.text).join(" ")}`}
            filters={FILTERS}
            sorts={SORTS}
            row={(l) => (
              <Link className="row" href={`/app/leads/${l.id}`}>
                <span className="face">
                  {l.name[0]}
                  <Brand name={l.platform} size={22} />
                </span>
                <span>
                  <b>
                    {l.name}, {l.product.toLowerCase()}
                  </b>
                  <small>{l.status === "new" ? showTimeLeft(l.replyBy, now) : showWhen(l.at, now)}</small>
                </span>
                <LeadTag status={l.status} />
                <ChevronRight />
              </Link>
            )}
            empty={
              <div className="empty">
                <Art name="person-heart-48" size={52} />
                <h2>No leads yet</h2>
                <p>Connect an account and people who want to buy will show here, each with a reply ready.</p>
                <Link className="b go" href="/app/staff">
                  Connect an account
                </Link>
              </div>
            }
          />
        </>
      )}
    </PageOf>
  );
}
