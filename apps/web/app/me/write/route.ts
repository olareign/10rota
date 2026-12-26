import { pass } from "@/lib/server";

/** Asking for words can take most of a minute. */
export const maxDuration = 90;
export const POST = (req: Request) => pass(req, "/write");
