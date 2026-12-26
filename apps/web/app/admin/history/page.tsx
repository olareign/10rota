import { showDateTime, type HistoryRow, type Page } from "@10rota/shared";
import type { Metadata } from "next";
import { AdminList } from "@/components/admin/tools";
import { Head } from "@/components/app/page-of";
import { load } from "@/lib/server";

export const metadata: Metadata = { title: "History" };

export default async function History({ searchParams }: PageProps<"/admin/history">) {
  const { search, page: n } = await searchParams;
  const asked = new URLSearchParams({ ...(typeof search === "string" && { search }), ...(typeof n === "string" && { page: n }) });
  const page = await load<Page<HistoryRow>>(`/admin/history?${asked}`, "/app");
  return (
    <div className="page">
      <Head title="History" text="What admins have changed. It can’t be edited." />
      <AdminList what="changes" one="change" page={page} empty="No changes yet">
        <ul className="card log" style={{ marginTop: 0 }}>
          {page.items.map((h) => (
            <li key={h.id}>
              {h.text}
              {h.business && <b>, {h.business}</b>}
              <small>
                {showDateTime(h.at)}, {h.who}
              </small>
            </li>
          ))}
        </ul>
      </AdminList>
    </div>
  );
}
