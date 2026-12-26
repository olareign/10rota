"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { z } from "zod";
import type { Answer } from "./server";

/** One way for every form: a problem shows under its field when someone leaves it, and goes the moment it is right. */
export function useForm<S extends z.ZodObject, F extends Record<keyof z.infer<S>, unknown>>(schema: S, first: F, onSend: (data: z.infer<S>) => Promise<Answer<unknown>>) {
  type Key = keyof F & string;
  type Errors = Partial<Record<Key, string | undefined>>;
  const [form, setForm] = useState(first);
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLFormElement>(null);

  const check = (next: F) => {
    const r = schema.safeParse(next);
    const found: Errors = {};
    if (!r.success) for (const i of r.error.issues) found[i.path[0] as Key] ??= i.message;
    return { r, found };
  };
  const set = <K extends Key>(k: K, v: F[K]) => {
    const next = { ...form, [k]: v };
    setForm(next);
    setProblem("");
    if (errors[k]) setErrors({ ...errors, [k]: check(next).found[k] });
  };
  const show = (found: Errors) => {
    setErrors(found);
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('[aria-invalid="true"], [aria-describedby$="-e"] input')?.focus());
  };
  return {
    form,
    errors,
    problem,
    busy,
    set,
    /** Everything a text field needs. */
    text: (k: Key) => ({
      name: k,
      value: String(form[k]),
      error: errors[k],
      onChange: (e: ChangeEvent<HTMLInputElement>) => set(k, e.target.value as F[Key]),
      onBlur: () => form[k] !== "" && setErrors({ ...errors, [k]: check(form).found[k] }),
    }),
    props: {
      ref: box,
      noValidate: true,
      onSubmit: async (e: FormEvent) => {
        e.preventDefault();
        if (busy) return;
        setProblem("");
        const { r, found } = check(form);
        if (!r.success) return show(found);
        setErrors({});
        setBusy(true);
        const got = await onSend(r.data).catch(() => null);
        setBusy(false);
        if (!got) setProblem("We couldn’t reach 10rota. Check your connection and try again.");
        else if (!got.ok) {
          if (got.field && got.field in form) show({ [got.field]: got.error } as Errors);
          else setProblem(got.error);
        }
      },
    },
  };
}
