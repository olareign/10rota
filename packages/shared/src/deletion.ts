import { z } from "zod";
import type { Page } from "./admin";

/* Asking us to delete what we keep. It can come from the public page, from the owner's account, or from Instagram or Facebook
   when someone removes 10rota there. Everyone gets a code, and a page where they can see what was done. */

export const DELETION_FROM = { form: "Our website", account: "Their account page", instagram: "Instagram", facebook: "Facebook" } as const;
export type DeletionFrom = keyof typeof DELETION_FROM;
/** "asked" still has something to happen. "nothing" means we looked and had nothing of theirs. */
export const DELETION_STATUS = { asked: "Waiting", done: "Deleted", nothing: "Nothing to delete", refused: "Turned down" } as const;
export type DeletionStatus = keyof typeof DELETION_STATUS;

/** What anyone with the code may see. It never says whose it was. */
export type Deletion = { code: string; from: DeletionFrom; status: DeletionStatus; askedAt: string; doneAt: string | null };

export const deletionCode = z.string().regex(/^[2-9A-Z]{12}$/, "We couldn’t find that request.");
/** From the link we emailed. */
export const deletionLinkSchema = z.object({ token: z.string().min(20, "This link isn’t complete.").max(200, "This link isn’t complete.") });
/** A sample has no password to ask for. */
export const deleteMineSchema = z.object({ password: z.string().max(128, "Keep it under 128 characters") });

export const DELETION_FILTERS = { look: "Needs a look", all: "All requests" } as const;
export const DELETION_SORTS = { newest: "Newest first", oldest: "Oldest first" } as const;
export const deletionQuery = z.object({
  search: z.string().trim().max(100).default(""),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  filter: z.enum(Object.keys(DELETION_FILTERS) as [keyof typeof DELETION_FILTERS]).default("look"),
  sort: z.enum(Object.keys(DELETION_SORTS) as [keyof typeof DELETION_SORTS]).default("newest"),
});
/** `who` is only kept while the request is open. `emailed` is null when no email was needed. */
export type DeletionRow = Deletion & { who: string | null; emailed: boolean | null };
export type DeletionPage = Page<DeletionRow>;
export const deletionActionSchema = z.object({ type: z.enum(["delete", "refuse"]), code: deletionCode });
export type DeletionAction = z.infer<typeof deletionActionSchema>;
