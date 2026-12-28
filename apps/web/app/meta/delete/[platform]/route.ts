import { call } from "@/lib/server";

export const maxDuration = 90;

/** Instagram and Facebook call this when someone removes 10rota there and asks for their data to be deleted. Our server checks that
    Meta signed it. The answer has to be in exactly this shape: where the person can look, and their code. */
export async function POST(req: Request, { params }: { params: Promise<{ platform: string }> }) {
  if (Number(req.headers.get("content-length") ?? 0) > 10_000) return Response.json({ error: "That’s too long." }, { status: 413 });
  const signed = (await req.formData().catch(() => null))?.get("signed_request");
  if (typeof signed !== "string") return Response.json({ error: "signed_request is missing." }, { status: 400 });
  const got = await call<{ url: string; confirmation_code: string }>(`/deletion/from/${encodeURIComponent((await params).platform)}`, { method: "POST", body: { signed } });
  return got.ok ? Response.json(got.data) : Response.json({ error: got.error }, { status: got.status || 503 });
}
