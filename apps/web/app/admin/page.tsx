import type { Overview } from "@10rota/shared";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Head } from "@/components/app/page-of";
import { Art } from "@/components/ui";
import { load } from "@/lib/server";

export default async function AdminHome() {
  const o = await load<Overview>("/admin/overview", "/app");
  const figures = [
    ["building-store-24", "Businesses", o.businesses, "/admin/businesses"],
    ["star-48", "Joined this week", o.thisWeek, "/admin/businesses?filter=new"],
    ["people-chat-48", "Here this week", o.hereThisWeek, "/admin/businesses?sort=seen"],
    ["checkmark-circle-48", "Posts approved", o.approved, "/admin/businesses"],
  ] as const;
  const attention = [
    [o.attention.password, "asked for a new password", "/admin/businesses?filter=password"],
    [o.attention.waiting, "waiting to hear about the sales manager", "/admin/businesses?filter=waiting"],
    [o.attention.used_up, "used all their free posts", "/admin/businesses?filter=used_up"],
  ] as const;
  const open = attention.filter(([n]) => n > 0);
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
            {open.map(([n, words, href]) => (
              <li key={href}>
                <Link href={href}>
                  <b>{n}</b>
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
