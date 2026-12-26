import type { Me } from "@10rota/shared";
import { UserRound } from "lucide-react";

/** The person's own picture, or the first letter of their name until they add one. */
export const MyFace = ({ me, size = 38 }: { me: Me | null; size?: number }) => (
  <span className="face mine" style={{ width: size, height: size, fontSize: size * 0.42 }}>
    {/* A private picture, already small. The image optimiser would keep a copy of it. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {me?.photo ? <img src={`/me/photo?v=${encodeURIComponent(me.photo)}`} alt="" width={size} height={size} /> : me?.name ? me.name[0]!.toUpperCase() : <UserRound />}
  </span>
);
