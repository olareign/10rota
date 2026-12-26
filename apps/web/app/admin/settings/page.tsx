import type { Overview, Settings } from "@10rota/shared";
import type { Metadata } from "next";
import { SettingsForm } from "@/components/admin/settings";
import { Head } from "@/components/app/page-of";
import { load } from "@/lib/server";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const [now, { emailsOn }] = await Promise.all([load<Settings>("/admin/settings", "/app"), load<Overview>("/admin/overview", "/app")]);
  return (
    <div className="page">
      <Head title="Settings" />
      <div className="cols even">
        <SettingsForm key={JSON.stringify(now)} now={now} />
        <section className="card hire">
          <h2>Emails</h2>
          <span className={`tag ${emailsOn ? "good" : "bad"}`}>{emailsOn ? "On" : "Off"}</span>
          <p className="soft-text">
            {emailsOn
              ? "People confirm their email with a code, and get their own link when they forget a password."
              : "Nobody can confirm an email or reset a password alone. Add RESEND_API_KEY and RESEND_FROM to the server on Render to switch them on."}
          </p>
        </section>
      </div>
    </div>
  );
}
