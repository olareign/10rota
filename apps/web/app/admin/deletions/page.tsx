import { DELETION_FILTERS, DELETION_SORTS, type DeletionPage } from "@10rota/shared";
import type { Metadata } from "next";
import { DeletionRows } from "@/components/admin/deletions";
import { AdminList } from "@/components/admin/tools";
import { Head } from "@/components/app/page-of";
import { load } from "@/lib/server";

export const metadata: Metadata = { title: "Deletions" };
const CHOICES = [
  { name: "filter", label: "Show", options: DELETION_FILTERS },
  { name: "sort", label: "Sort by", options: DELETION_SORTS },
];

export default async function DeletionsPage({ searchParams }: PageProps<"/admin/deletions">) {
  const asked = new URLSearchParams(Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  const list = await load<DeletionPage>(`/admin/deletions?${asked}`, "/app");
  const all = asked.get("filter") === "all";
  return (
    <div className="page">
      <Head title="Deletions" text="Most finish by themselves. Once one is settled, we don’t keep who it was." />
      <AdminList what={all ? "requests" : "to look at"} one={all ? "request" : "to look at"} find="codes and emails" page={list} choices={CHOICES} empty={all ? "Nobody has asked yet" : "Nothing needs a look"}>
        <DeletionRows rows={list.items} />
      </AdminList>
    </div>
  );
}
