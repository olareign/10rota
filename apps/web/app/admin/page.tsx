import type { Overview } from "@10rota/shared";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Head } from "@/components/app/page-of";
import { Art } from "@/components/ui";
import { attention } from "@/lib/attention";
import { load } from "@/lib/server";

export default async function AdminHome() {
  const o = await load<Overview>("/admin/overview", "/app");
  const figures = [
    ["building-store-24", "Businesses", o.businesses, "/admin/businesses"],
    ["star-48", "Joined this week", o.thisWeek, "/admin/businesses?filter=new"],
    ["people-chat-48", "Here this week", o.hereThisWeek, "/admin/businesses?sort=seen"],
    ["checkmark-circle-48", "Posts approved", o.approved, "/admin/businesses"],
  ] as const;
  const open = attention(o);
  return (
    <div className="page">
      <Head title="Overview" />
      <div className="figures four">
        {figures.map(([icon, label, n, href]) => (
          <Link key={label} className="card" href={href}>
            <Art name={icon} size={36} />
            <span>
              {label}
              <b>{n}</b>
            </span>
          </Link>
        ))}
      </div>
      <section className="card">
        <h2>Needs attention</h2>
        {open.length ? (
          <ul className="todo">
            {open.map(({ n, words, href, alone }) => (
              <li key={href}>
                <Link href={href}>
                  {!alone && <b>{n}</b>}
                  {words}
                  <ArrowRight />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="soft-text">Nothing is waiting for you.</p>
        )}
      </section>
      <p className="soft-text small">{o.samplesToday === 1 ? "1 sample shop was" : `${o.samplesToday} sample shops were`} opened in the last day. Samples aren’t counted above.</p>
    </div>
  );
}
