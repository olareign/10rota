import type { Overview } from "@10rota/shared";
import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AdminShell } from "@/components/admin/shell";
import { Loading } from "@/components/skeleton";
import { load } from "@/lib/server";
import "@/styles/app.css";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

async function Inside({ children }: { children: ReactNode }) {
  const { attention } = await load<Overview>("/admin/overview", "/app");
  return <AdminShell waiting={attention.waiting + attention.password}>{children}</AdminShell>;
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
