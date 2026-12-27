import { z } from "zod";
import { CAPTION_MAX, type Workspace } from "./schema";

/* Hashtags: the ones a business saves go on the end of every new post. Kept without the "#". */

/** Instagram and TikTok both stop at five on a post, so nothing here goes over it. */
export const TAGS_MAX = 5;
const TAG = "#[\\p{L}\\p{M}\\p{N}_]+";
const LAST_LINE = new RegExp(`(\\n+)[ \\t]*(${TAG}(?:[ \\t]+${TAG})*)\\s*$`, "u");

export const tagsIn = (text: string) => (text.match(new RegExp(TAG, "gu")) ?? []).map((t) => t.slice(1)).filter((t) => /\p{L}/u.test(t));
/** Each tag once, however it is written, up to the most a post can have. */
const once = (tags: readonly string[], max = TAGS_MAX) => tags.filter((t, i) => tags.findIndex((o) => o.toLowerCase() === t.toLowerCase()) === i).slice(0, max);
export const showTags = (tags: readonly string[]) => tags.map((t) => `#${t}`).join(" ");

const split = (text: string) => text.split(/[\s,#]+/).filter(Boolean);
/** What an owner types: with or without "#", with commas or spaces. */
export const tagsSchema = z.object({
  tags: z
    .string()
    .trim()
    .max(200, "Keep it under 200 characters")
    .superRefine((text, ctx) => {
      const tags = split(text);
      const odd = tags.find((t) => !new RegExp(`^${TAG}$`, "u").test(`#${t}`) || !/\p{L}/u.test(t));
      const long = tags.find((t) => t.length > 30);
      if (odd) ctx.addIssue({ code: "custom", message: `“${odd.slice(0, 20)}” won’t work. Use letters and numbers only` });
      else if (long) ctx.addIssue({ code: "custom", message: "Keep each hashtag under 30 letters" });
      else if (once(tags, 99).length > TAGS_MAX) ctx.addIssue({ code: "custom", message: `Keep it to ${TAGS_MAX}. Instagram and TikTok allow no more` });
    }),
});
export const readTags = (text: string) => once(split(text));

/** The hashtags every new post gets. Until the owner chooses, that is the business name. */
export function savedTags({ knows, business }: { knows: Pick<Workspace["knows"], "tags">; business: Pick<Workspace["business"], "name"> }): string[] {
  if (knows.tags) return knows.tags;
  const words = business.name.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const name = words.map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");
  return /\p{L}/u.test(name) && name.length <= 30 ? [name] : [];
}

/** The hashtags on the last line of a post. */
export const endTags = (caption: string) => tagsIn(caption.match(LAST_LINE)?.[2] ?? "");

/** Puts `tags` on the last line, in place of any already there. Tags inside the words count towards the most a post can have. */
export function withTags(caption: string, tags: readonly string[], name = ""): string {
  const end = caption.match(LAST_LINE);
  const body = (end ? caption.slice(0, end.index) : caption).trimEnd();
  const gap = end ? end[1]! : body.split("\n").at(-1) === name ? "\n" : "\n\n";
  const inside = tagsIn(body).map((t) => t.toLowerCase());
  let left = once(tags, 99).filter((t) => !inside.includes(t.toLowerCase())).slice(0, Math.max(0, TAGS_MAX - new Set(inside).size));
  while (left.length && body.length + gap.length + showTags(left).length > CAPTION_MAX) left = left.slice(0, -1);
  return left.length ? body + gap + showTags(left) : body;
}

/** A post with the business's own hashtags first, then any that were written for it. */
export const withOurs = (caption: string, saved: readonly string[], name = "") => withTags(caption, [...saved, ...endTags(caption)], name);

/** The same post after the owner changed their hashtags: the old ones go, the new ones come. */
export function retag(caption: string, old: readonly string[], now: readonly string[], name = "") {
  const gone = old.map((t) => t.toLowerCase());
  return withTags(caption, [...now, ...endTags(caption).filter((t) => !gone.includes(t.toLowerCase()))], name);
}
