import { sendPicture } from "@/lib/server";

/** Where Instagram, Facebook and TikTok fetch an owner's photo from. The address can't be guessed and stops working soon after. */
export async function GET(_: Request, { params }: { params: Promise<{ pic: string }> }) {
  const pic = (await params).pic.match(/^([0-9a-f-]{36})\.jpg$/)?.[1];
  const photo = pic && (await sendPicture(pic));
  if (!photo) return new Response(null, { status: 404 });
  return new Response(photo, { headers: { "content-type": "image/jpeg", "x-content-type-options": "nosniff", "cache-control": "no-store", "x-robots-tag": "noindex" } });
}
