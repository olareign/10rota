import { call, pass } from "@/lib/server";

type At = { params: Promise<{ platform: string; what: string }> };
const path = async ({ params }: At) => {
  const { platform, what } = await params;
  return `/accounts/${encodeURIComponent(platform)}/${encodeURIComponent(what)}`;
};

/** Connecting, disconnecting and choosing a Page. Talking to a platform can take a while. */
export const maxDuration = 90;
export const POST = async (req: Request, at: At) => pass(req, await path(at));
/** The Pages to choose from. */
export const GET = async (req: Request, at: At) => Response.json(await call(`${await path(at)}?state=${encodeURIComponent(new URL(req.url).searchParams.get("state") ?? "")}`));
