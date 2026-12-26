import { pass } from "@/lib/server";

export const POST = (req: Request) => pass(req, "/photos");
