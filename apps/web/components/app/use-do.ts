"use client";

import type { Action } from "@10rota/shared";
import { useTalk } from "@/components/ui";
import { useHere } from "@/lib/workspace";

/** Runs an action and says what happened. `undo` is offered for a few seconds after it works. */
export function useDo() {
  const { toast } = useTalk();
  const { send } = useHere();
  return async (action: Action, undo?: Action) => {
    const say = async (a: Action) => {
      const r = await send(a);
      return [r.ok, r.ok ? r.said : r.error] as const;
    };
    const [ok, words] = await say(action);
    toast(words, ok && undo ? async () => toast((await say(undo))[1]) : undefined);
    return ok;
  };
}
