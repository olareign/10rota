import Anthropic, { APIConnectionTimeoutError, APIError, APIUserAbortError } from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Quality } from "@10rota/shared";
import type { z } from "zod";

/* The only file that talks to Claude. It asks for an answer in a fixed shape, and adds up what each try cost. */

export const MODEL: Record<Quality, string> = { best: "claude-opus-5-6", balanced: "claude-sonnet-5-6", lowest: "claude-haiku-5-5" };
/** Dollars for a million tokens, which is also millionths of a dollar for one. From platform.claude.com, 26 December 2026. */
const PRICE: Record<string, { in: number; out: number; read: number }> = {
  "claude-opus-5-6": { in: 4, out: 20, read: 0.2 },
  "claude-sonnet-5-6": { in: 2, out: 10, read: 0.1 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5, read: 0.01 },
};
/** Another model steps in when the first won't answer. Counted at the highest price it could have. */
const OTHER = { in: 5, out: 25, read: 0.5 };
const FALLBACK = "server-side-fallback-2026-07-01";
/** The website gives up after a minute, so we do a little before. */
const WAIT = 52_000;
const TRIES = 2;

type Counted = { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };
const priceOf = (model: string, u: Counted) => {
  const p = PRICE[model] ?? OTHER;
  return (u.input_tokens + (u.cache_creation_input_tokens ?? 0) * 1.25) * p.in + (u.cache_read_input_tokens ?? 0) * p.read + u.output_tokens * p.out;
};
export function costOf(message: Pick<Anthropic.Beta.BetaMessage, "model" | "usage">) {
  // Each model that took part is billed on its own, and listed on its own.
  const parts = (message.usage.iterations ?? []).filter((i) => i.type === "message" || i.type === "fallback_message");
  return parts.length ? parts.reduce((sum, i) => sum + priceOf(("model" in i && i.model) || message.model, i), 0) : priceOf(message.model, message.usage);
}

/** What went wrong, for the admin, and what the tries cost all the same. `sure` is false when we were never told. */
export class Unwritten extends Error {
  constructor(
    readonly problem: string,
    readonly cost: number,
    readonly sure = true,
    readonly refused = false,
  ) {
    super(problem);
  }
}

export type Asked<T extends z.ZodType> = {
  system: string;
  content: Anthropic.Beta.BetaContentBlockParam[];
  shape: T;
  effort: "low" | "medium";
  tools?: Anthropic.Beta.BetaToolUnion[];
  /** Says what is wrong with an answer, in words the writer can act on. "" when it is good. */
  check?: (answer: z.infer<T>) => string;
};

export class Claude {
  private readonly client: Anthropic;
  constructor(apiKey: string, baseURL: string) {
    this.client = new Anthropic({ apiKey, authToken: null, baseURL, maxRetries: 1 });
  }

  /** An answer in the shape asked for, or Unwritten. Never anything half right. */
  async ask<T extends z.ZodType>(model: string, { system, content, shape, effort, tools, check }: Asked<T>): Promise<{ answer: z.infer<T>; cost: number }> {
    const signal = AbortSignal.timeout(WAIT);
    // The library leaves out what Claude refuses in a shape, such as the smallest and largest number.
    const format = betaZodOutputFormat(shape);
    let cost = 0;
    let wrong = "";
    try {
      for (let i = 0; i < TRIES; i++) {
        const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: wrong ? [...content, { type: "text", text: `Your last try can’t be used. ${wrong} Write it again without that.` }] : content }];
        let message: Anthropic.Beta.BetaMessage;
        for (let turn = 0; ; turn++) {
          message = await this.client.beta.messages.create(
            {
              model,
              max_tokens: 6000,
              system,
              messages,
              output_config: { effort, format },
              ...(tools && { tools }),
              // Haiku has nobody to step in for it.
              ...(model !== MODEL.lowest && { fallbacks: "default" as const, betas: [FALLBACK] }),
            },
            { signal },
          );
          cost += costOf(message);
          // A long read can stop for breath and ask to carry on.
          if (message.stop_reason !== "pause_turn" || turn === 2) break;
          messages.push({ role: "assistant", content: message.content });
        }
        if (message.stop_reason === "refusal") throw new Unwritten("Claude wouldn’t write it", cost, true, true);
        const text = message.content.filter((b) => b.type === "text").at(-1)?.text;
        if (message.stop_reason !== "end_turn" || !text) {
          wrong = "It stopped before the end.";
          continue;
        }
        const found = shape.safeParse(JSON.parse(text));
        wrong = found.success ? (check?.(found.data) ?? "") : "It didn’t have the shape asked for.";
        if (found.success && !wrong) return { answer: found.data, cost: Math.ceil(cost) };
      }
      throw new Unwritten(`Not usable after ${TRIES} tries. ${wrong}`, Math.ceil(cost));
    } catch (e) {
      if (e instanceof Unwritten) throw e;
      if (e instanceof APIConnectionTimeoutError || e instanceof APIUserAbortError) throw new Unwritten("Claude took too long", Math.ceil(cost), false);
      if (e instanceof APIError) throw new Unwritten(e.status ? `Claude answered ${e.status}: ${said(e)}` : "Claude couldn’t be reached", Math.ceil(cost));
      throw new Unwritten(e instanceof SyntaxError ? "The answer was cut short" : "Something broke while writing", Math.ceil(cost));
    }
  }
}

/** Claude's own reason, such as having no credit left. Short, because an admin reads it. */
const said = (e: APIError) => {
  const inside = e.error as { error?: { message?: unknown } } | undefined;
  return typeof inside?.error?.message === "string" ? inside.error.message.slice(0, 160) : "no reason given";
};
