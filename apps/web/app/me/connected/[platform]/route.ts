import { platformSchema, type Finished } from "@10rota/shared";
import { redirect } from "next/navigation";
import { call } from "@/lib/server";

export const maxDuration = 90;

/** Where a platform sends the owner back to. Only our own short words go in the next address, never theirs. */
export async function GET(req: Request, { params }: { params: Promise<{ platform: string }> }) {
  const found = platformSchema.safeParse((await params).platform);
  if (!found.success) redirect("/app/staff");
  const platform = found.data;
  const back = (why: string) => redirect(`/app/staff/connect/${platform}?no=${why}`);
  const q = new URL(req.url).searchParams;
  const [code, state] = [q.get("code"), q.get("state")];
  if (q.get("error")) back("cancelled");
  if (!code || !state) return back("again");
  const got = await call<Finished>(`/accounts/${platform}/finish`, { method: "POST", body: { code, state } });
  if (!got.ok) {
    if (got.status === 401) redirect("/sign-in");
    return back(got.status === 410 ? "late" : got.field === "boxes" || got.field === "page" ? got.field : "again");
  }
  if (got.data.pages) redirect(`/app/staff/connect/${platform}?choose=${encodeURIComponent(state)}`);
  redirect(got.data.post ? `/app/posts/${encodeURIComponent(got.data.post)}?connected=${platform}` : `/app/staff?connected=${platform}`);
}
