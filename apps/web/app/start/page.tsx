import type { Me, Workspace } from "@10rota/shared";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Gate } from "@/components/app/gate";
import { StartFlow } from "@/components/app/start-flow";
import { call, offer, whoIsHere } from "@/lib/server";

export const metadata: Metadata = { title: "Start free" };
export default async function Start() {
  const [here, { signUpsOpen }] = await Promise.all([whoIsHere(), offer()]);
  if (here?.role === "admin") redirect("/admin");
  // Someone in a sample shop may be here to start their own.
  const me = here?.email ? here : null;
  const got = me && (await call<{ ws: Workspace; me: Me }>("/workspace"));
  return (
    <Gate>
      <StartFlow me={me} ws={got?.ok ? got.data.ws : null} open={signUpsOpen} />
    </Gate>
  );
}
