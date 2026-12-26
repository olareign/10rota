import type { Metadata } from "next";
import { Shell } from "@/components/app/shell";
import "@/styles/app.css";

export const metadata: Metadata = { title: "Home", robots: { index: false } };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <Shell>{children}</Shell>;
}
