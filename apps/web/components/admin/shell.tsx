"use client";

import { Building2, History, House, Settings } from "lucide-react";
import type { ReactNode } from "react";
import { Frame } from "@/components/app/frame";
import { SignOut } from "@/components/app/sign-out";

export const AdminShell = ({ waiting, children }: { waiting?: number; children: ReactNode }) => (
  <Frame
    places={[
      { href: "/admin", label: "Overview", icon: House },
      { href: "/admin/businesses", label: "Businesses", icon: Building2, ...(waiting && { waiting }) },
      { href: "/admin/history", label: "History", icon: History },
      { href: "/admin/settings", label: "Settings", icon: Settings },
    ]}
    right={<SignOut />}
  >
    <div className="preview quiet">
      <p>10rota admin</p>
    </div>
    {children}
  </Frame>
);
