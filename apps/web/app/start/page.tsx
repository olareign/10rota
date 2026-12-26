import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Gate } from "@/components/app/gate";
import { StartFlow } from "@/components/app/start-flow";
import { offer, whoIsHere } from "@/lib/server";

export const metadata: Metadata = { title: "Start free" };
export default async function Start() {
  const [me, { signUpsOpen }] = await Promise.all([whoIsHere(), offer()]);
  if (me?.role === "admin") redirect("/admin");
  return (
    <Gate>
      <StartFlow signedInAs={me?.email ?? null} open={signUpsOpen} />
    </Gate>
  );
}
