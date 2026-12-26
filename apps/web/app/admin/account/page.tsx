import type { Me } from "@10rota/shared";
import type { Metadata } from "next";
import { Account } from "@/components/app/account";
import { load } from "@/lib/server";

export const metadata: Metadata = { title: "Your account" };
export default async function MyAccount() {
  const me = await load<Me>("/auth/me", "/app");
  return (
    <div className="page">
      <Account me={me} />
    </div>
  );
}
