import { WRITING_SORTS, showDateTime, showSpent, type WritingReport, type WritingState } from "@10rota/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminList } from "@/components/admin/tools";
import { WritingForm } from "@/components/admin/writing";
import { Head } from "@/components/app/page-of";
import { Art } from "@/components/ui";
import { load } from "@/lib/server";

export const metadata: Metadata = { title: "Writing" };
const CHOICES = [{ name: "sort", label: "Sort by", options: WRITING_SORTS }];
const NOTE: Record<WritingState, string> = {
  on: "",
  off: "Writing is off. Posts come from ready-made ideas.",
  no_key: "Staff can’t write yet. Add ANTHROPIC_API_KEY to the server on Render to switch it on. Until then, posts come from ready-made ideas.",
  limit: "This month’s limit is used, so writing has stopped. Raise the limit, or it starts again next month.",
};

export default async function WritingPage({ searchParams }: PageProps<"/admin/writing">) {
  const asked = new URLSearchParams(Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  const w = await load<WritingReport>(`/admin/writing?${asked}`, "/app");
  const used = Math.min(100, Math.round(w.spent / (w.settings.monthly * 10_000)));
  const figures = [
    ["image-48", "Posts written", w.posts],
    ["edit-32", "Changes asked for", w.changes],
    ["building-store-24", "Businesses writing", w.businesses],
    ["shield-checkmark-48", "Didn’t work", w.failed],
  ] as const;
  return (
    <div className="page">
      <Head title="Writing" text="This month, in every business. What they wrote stays private." />
      {NOTE[w.state] && <p className="note">{NOTE[w.state]}</p>}
      <div className="figures four">
        {figures.map(([icon, label, n]) => (
          <div key={label} className="card">
            <Art name={icon} size={36} />
            <span>
              {label}
              <b>{n}</b>
            </span>
          </div>
        ))}
      </div>
      <div className="cols even">
        <WritingForm key={JSON.stringify(w.settings)} now={w.settings} />
        <div className="stack">
          <section className="card stack">
            <div className="over flat">
              <h2>This month</h2>
              <b>
                {showSpent(w.spent)} of ${w.settings.monthly}
              </b>
            </div>
            <div className="meter" role="img" aria-label={`${used}% of this month’s limit used`}>
              <i style={{ width: `${used}%` }} />
            </div>
            <p className="soft-text small">You get an email at 80%. At the limit, writing stops and nothing else does.</p>
            {w.lastProblem && (
              <p className="small">
                <b>Last problem, {showDateTime(w.lastProblem.at)}:</b> {w.lastProblem.text}
              </p>
            )}
          </section>
        </div>
      </div>
      <h2>By business</h2>
      <AdminList what="businesses" one="business" page={w.list} choices={CHOICES} empty="Nobody has asked for writing this month">
        <div className="card wide-sheet">
          <table className="sheet">
            <thead>
              <tr>
                <th>Business</th>
                <th className="n">Posts</th>
                <th className="n">Changes</th>
                <th className="n">Asks</th>
                <th className="n">Spent</th>
              </tr>
            </thead>
            <tbody>
              {w.list.items.map((b) => (
                <tr key={b.id}>
                  <td>
                    <Link className="link" href={`/admin/businesses/${b.id}`}>
                      {b.name}
                    </Link>
                  </td>
                  <td className="n">{b.posts}</td>
                  <td className="n">{b.changes}</td>
                  <td className="n">{b.asks}</td>
                  <td className="n">{showSpent(b.spent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AdminList>
    </div>
  );
}
