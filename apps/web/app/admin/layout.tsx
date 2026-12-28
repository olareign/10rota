import type { Me, Overview } from "@10rota/shared";
import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AdminShell } from "@/components/admin/shell";
import { Loading } from "@/components/skeleton";
import { attention } from "@/lib/attention";
import { load } from "@/lib/server";
import "@/styles/app.css";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

async function Inside({ children }: { children: ReactNode }) {
  const [overview, me] = await Promise.all([load<Overview>("/admin/overview", "/app"), load<Me>("/auth/me", "/app")]);
  const { deletions, accounts, waiting, password, emails } = overview.attention;
  return (
    <AdminShell me={me} waiting={waiting + password + emails} look={accounts} erase={deletions} news={attention(overview).map(({ n, words, href, alone }) => ({ href, text: alone ? words : `${n} ${words}` }))}>
      {children}
    </AdminShell>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <AdminShell>
          <Loading />
        </AdminShell>
      }
    >
      <Inside>{children}</Inside>
    </Suspense>
  );
}
