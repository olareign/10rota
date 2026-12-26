"use client";

import type { Me } from "@10rota/shared";
import { Building2, CircleUserRound, History, House, PenLine, Settings } from "lucide-react";
import type { ReactNode } from "react";
import { Frame, type News } from "@/components/app/frame";

const PLACES = [
  { href: "/admin", label: "Overview", icon: House },
  { href: "/admin/businesses", label: "Businesses", icon: Building2 },
  { href: "/admin/writing", label: "Writing", icon: PenLine },
  { href: "/admin/history", label: "History", icon: History },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];
const YOU = [{ href: "/admin/account", label: "Account", icon: CircleUserRound }];

export function AdminShell({ me = null, news = [], waiting, children }: { me?: Me | null; news?: readonly News[]; waiting?: number; children: ReactNode }) {
  return (
    <Frame
      home="/admin"
      me={me}
      under="10rota admin"
      links={YOU}
      news={news}
      find={{
        label: "Search businesses",
        look: (text) => [...PLACES, ...YOU].filter((p) => p.label.toLowerCase().includes(text.toLowerCase())).map((p) => ({ href: p.href, label: p.label, small: "Page" })),
        all: (text) => `/admin/businesses?search=${encodeURIComponent(text)}`,
      }}
      groups={[{ places: PLACES.map((p) => (p.href === "/admin/businesses" ? { ...p, waiting } : p)) }, { label: "You", places: YOU.map((p) => ({ ...p, wide: true })) }]}
    >
      {children}
    </Frame>
  );
}
