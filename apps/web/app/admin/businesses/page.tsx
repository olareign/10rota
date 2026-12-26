import { BUSINESS_FILTERS, BUSINESS_SORTS, KIND_NAME, showPosts, type BusinessRow, type Page } from "@10rota/shared";
import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminList } from "@/components/admin/tools";
import { Head } from "@/components/app/page-of";
import { load } from "@/lib/server";

export const metadata: Metadata = { title: "Businesses" };
const CHOICES = [
  { name: "filter", label: "Show", options: BUSINESS_FILTERS },
  { name: "sort", label: "Sort by", options: BUSINESS_SORTS },
];

const Tag = ({ b }: { b: BusinessRow }) => {
  const [words, tone] = b.removed
    ? ["Removed", ""]
    : b.stopped
      ? ["Stopped", "bad"]
      : b.forgotPassword
        ? ["Forgot password", "say"]
        : !b.confirmed
          ? ["Email not confirmed", "warn"]
        : !b.introduced
          ? ["Stopped halfway", "warn"]
        : b.waitingSince && !b.contacted
          ? ["Waiting list", "say"]
          : b.approved >= b.freePosts
            ? ["Free posts used", "warn"]
            : ["Working", "good"];
  return <span className={`tag ${tone}`}>{words}</span>;
};

export default async function Businesses({ searchParams }: PageProps<"/admin/businesses">) {
  const asked = new URLSearchParams(Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  const page = await load<Page<BusinessRow>>(`/admin/businesses?${asked}`, "/app");
  return (
    <div className="page">
      <Head title="Businesses" text="Everyone who has signed up." />
      <AdminList what="businesses" one="business" page={page} choices={CHOICES} empty="Nobody has signed up yet">
        <ul className="rows">
          {page.items.map((b) => (
            <li key={b.id}>
              <Link className="row" href={`/admin/businesses/${b.id}`}>
                <span className="face">{b.name[0]}</span>
                <span>
                  <b>{b.name}</b>
                  <small>
                    {b.person && `${b.person}, `}
                    {b.email}, {b.introduced && `${KIND_NAME[b.kind].toLowerCase()}, `}
                    {showPosts(b.approved)} approved
                  </small>
                </span>
                <Tag b={b} />
                <ChevronRight />
              </Link>
            </li>
          ))}
        </ul>
      </AdminList>
    </div>
  );
}
