import { pass, picture } from "@/lib/server";

type At = { params: Promise<{ id: string }> };
const path = async ({ params }: At) => `/photos/${encodeURIComponent((await params).id)}`;

/** One of the business's own photos. It never changes, so the owner's browser may keep it. */
export async function GET(_: Request, at: At) {
  const photo = await picture(await path(at));
  if (!photo) return new Response(null, { status: 404 });
  return new Response(photo, { headers: { "content-type": "image/jpeg", "x-content-type-options": "nosniff", "cache-control": "private, max-age=86400" } });
}
/** Takes it off the list. */
export const POST = async (req: Request, at: At) => pass(req, `${await path(at)}/remove`);
