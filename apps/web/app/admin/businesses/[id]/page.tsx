import { EMAIL_NAME, KIND_NAME, PLATFORM_NAME, showDateTime, type BusinessDetail } from "@10rota/shared";
import type { Metadata } from "next";
import { BusinessActions } from "@/components/admin/business";
import { Head } from "@/components/app/page-of";
import { load } from "@/lib/server";

export const metadata: Metadata = { title: "Business" };

const Log = ({ title, empty, items }: { title: string; empty: string; items: { at: string; text: string; who?: string }[] }) => (
  <section className="card late">
    <h2>{title}</h2>
    {items.length ? (
      <ul className="log">
        {items.map((e, i) => (
          <li key={i}>
            {e.text}
            <small>
              {showDateTime(e.at)}
              {e.who && `, ${e.who}`}
            </small>
          </li>
        ))}
      </ul>
    ) : (
      <p className="soft-text">{empty}</p>
    )}
  </section>
);

export default async function Business({ params }: PageProps<"/admin/businesses/[id]">) {
  const b = await load<BusinessDetail>(`/admin/businesses/${encodeURIComponent((await params).id)}`, "/app");
  const facts = [
    ["Name", b.person || "Not given"],
    ["Email", b.email],
    ["Email confirmed", b.confirmed ? "Yes" : "Not yet"],
    ["Introduced the business", b.introduced ? "Yes" : "Not yet"],
    ["Joined", showDateTime(b.joined)],
    ["Last here", showDateTime(b.seen)],
    ["Free posts", `${b.approved} of ${b.freePosts} used`],
    ["Connected accounts", b.accounts.map((p) => PLATFORM_NAME[p]).join(", ") || "None"],
    ["Posts made", b.posts],
    ["Leads", b.leads],
    ...(b.waitingSince ? [["Joined waiting list", showDateTime(b.waitingSince)] as const] : []),
  ] as const;
  return (
    <div className="page">
      <Head title={b.name} {...(b.introduced && { text: KIND_NAME[b.kind] })} back={{ href: "/admin/businesses", label: "Businesses" }} />
      <div className="cols reorder">
        <div className="stack">
          <section className="card">
            <dl className="facts long">
              {facts.map(([k, v]) => (
                <div key={k} style={{ display: "contents" }}>
                  <dt>{k}</dt>
                  <dd style={{ overflowWrap: "anywhere" }}>{v}</dd>
                </div>
              ))}
            </dl>
          </section>
          <Log title="What they’ve done" empty="Nothing yet." items={b.activity} />
          <Log title="Emails we sent them" empty="None yet." items={b.emails.map((e) => ({ at: e.at, text: `${EMAIL_NAME[e.kind]}. ${{ sent: "Sent", failed: "Didn’t go out", sending: "On its way" }[e.status]}.` }))} />
          <Log title="What admins have done" empty="Nothing yet." items={b.history} />
        </div>
        <div className="stack soft">
          <BusinessActions key={`${b.freePosts}`} b={b} />
        </div>
      </div>
    </div>
  );
}
