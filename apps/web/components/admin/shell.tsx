"use client";

import type { Me } from "@10rota/shared";
import { Building2, CircleUserRound, History, Share2, House, PenLine, Settings, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Frame, type News, type Place } from "@/components/app/frame";

// A phone’s bottom bar has room for five. The others are under the person’s picture there.
const PLACES: Place[] = [
  { href: "/admin", label: "Overview", icon: House },
  { href: "/admin/businesses", label: "Businesses", icon: Building2 },
  { href: "/admin/accounts", label: "Accounts", icon: Share2 },
  { href: "/admin/writing", label: "Writing", icon: PenLine },
  { href: "/admin/history", label: "History", icon: History },
  { href: "/admin/deletions", label: "Deletions", icon: Trash2, wide: true },
  { href: "/admin/settings", label: "Settings", icon: Settings, wide: true },
];
const YOU = [{ href: "/admin/account", label: "Account", icon: CircleUserRound }];

export function AdminShell({ me = null, news = [], waiting, look, erase, children }: { me?: Me | null; news?: readonly News[]; waiting?: number; look?: number; erase?: number; children: ReactNode }) {
  return (
    <Frame
      home="/admin"
      me={me}
      under="10rota admin"
      links={[...YOU, ...PLACES.filter((p) => p.wide)]}
      news={news}
      find={{
        label: "Search businesses",
        look: (text) => [...PLACES, ...YOU].filter((p) => p.label.toLowerCase().includes(text.toLowerCase())).map((p) => ({ href: p.href, label: p.label, small: "Page" })),
        all: (text) => `/admin/businesses?search=${encodeURIComponent(text)}`,
      }}
      groups={[PLACES.map((p) => (p.href === "/admin/businesses" ? { ...p, waiting } : p.href === "/admin/accounts" ? { ...p, waiting: look } : p.href === "/admin/deletions" ? { ...p, waiting: erase } : p)), YOU.map((p) => ({ ...p, wide: true }))]}
    >
      {children}
    </Frame>
  );
}
