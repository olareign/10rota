import { workspaceSchema, type Me, type Workspace } from "@10rota/shared";
import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { Shell } from "@/components/app/shell";
import { Loading } from "@/components/skeleton";
import { load } from "@/lib/server";
import { WorkspaceProvider } from "@/lib/workspace";
import "@/styles/app.css";

export const metadata: Metadata = { title: "Home", robots: { index: false } };

async function Records({ children }: { children: ReactNode }) {
  const { id, ws, me } = await load<{ id: string; ws: Workspace; me: Me }>("/workspace", "/admin");
  // Checked here too: for a few minutes after a release the server can still be the one before, with fewer parts.
  // The key makes another business start clean, instead of being compared with the last one's changes.
  return (
    <WorkspaceProvider key={id} first={workspaceSchema.parse(ws)} me={me} at={new Date().toISOString()}>
      <Shell>{children}</Shell>
    </WorkspaceProvider>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <Shell>
          <Loading />
        </Shell>
      }
    >
      <Records>{children}</Records>
    </Suspense>
  );
}
