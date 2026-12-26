import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ConfirmPage } from "@/components/app/code";
import { Gate } from "@/components/app/gate";
import { whoIsHere } from "@/lib/server";

export const metadata: Metadata = { title: "Enter your code", robots: { index: false } };
export default async function Confirm() {
  const me = await whoIsHere();
  if (!me) redirect("/sign-in");
  if (me.confirmed && !me.confirming) redirect(me.role === "admin" ? "/admin" : "/app");
  return (
    <Gate>
      <ConfirmPage me={me} />
    </Gate>
  );
}
