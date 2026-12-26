import type { Settings } from "@10rota/shared";
import type { Metadata } from "next";
import { SettingsForm } from "@/components/admin/settings";
import { Head } from "@/components/app/page-of";
import { load } from "@/lib/server";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const now = await load<Settings>("/admin/settings", "/app");
  return (
    <div className="page">
      <Head title="Settings" />
      <div className="cols">
        <SettingsForm key={JSON.stringify(now)} now={now} />
      </div>
    </div>
  );
}
