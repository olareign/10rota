import { ACCOUNT_FILTERS, ACCOUNT_SORTS, type AccountsReport } from "@10rota/shared";
import type { Metadata } from "next";
import { AccountRows, PlatformCard } from "@/components/admin/accounts";
import { AdminList } from "@/components/admin/tools";
import { Head } from "@/components/app/page-of";
import { load } from "@/lib/server";

export const metadata: Metadata = { title: "Connected accounts" };
const CHOICES = [
  { name: "filter", label: "Show", options: ACCOUNT_FILTERS },
  { name: "sort", label: "Sort by", options: ACCOUNT_SORTS },
];

export default async function AccountsPage({ searchParams }: PageProps<"/admin/accounts">) {
  const asked = new URLSearchParams(Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  const { platforms, list } = await load<AccountsReport>(`/admin/accounts?${asked}`, "/app");
  const all = asked.get("filter") === "all";
  return (
    <div className="page">
      <Head title="Connected accounts" text="You see the account and what went wrong. You don’t see the words of the post." />
      <ul className="platforms">
        {platforms.map((p) => (
          <PlatformCard key={p.platform} {...p} />
        ))}
      </ul>
      <h2>{all ? "All accounts" : "Needs a look"}</h2>
      <AdminList what={all ? "accounts" : "to look at"} one={all ? "account" : "to look at"} find="businesses and accounts" page={list} choices={CHOICES} empty={all ? "Nobody has connected an account yet" : "Nothing needs a look"}>
        <AccountRows rows={list.items} />
      </AdminList>
    </div>
  );
}
