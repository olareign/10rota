import { picture } from "@/lib/server";

/** The signed-in person's own picture. The address changes with every new one, so a browser may keep it. */
export async function GET() {
  const photo = await picture("/auth/photo");
  if (!photo) return new Response(null, { status: 404 });
  return new Response(photo, { headers: { "content-type": "image/jpeg", "x-content-type-options": "nosniff", "cache-control": "private, max-age=86400" } });
}
