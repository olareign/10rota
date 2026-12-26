"use client";

import type { Action } from "@tenrota/shared";
import { useTalk } from "@/components/ui";
import { send } from "@/lib/workspace";

/** Runs an action and says what happened. `undo` is offered for a few seconds after it works. */
export function useDo() {
  const { toast } = useTalk();
  return (action: Action, undo?: Action) => {
    const result = send(action);
    toast(result.ok ? result.said : result.error, result.ok && undo ? () => toast(say(undo)) : undefined);
    return result.ok;
  };
}
const say = (a: Action) => {
  const r = send(a);
  return r.ok ? r.said : r.error;
};
