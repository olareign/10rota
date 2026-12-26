"use client";

import { GOALS, GOAL_NAME, KINDS, KIND_EXAMPLE, KIND_NAME, aboutSchema, introSchema, type Goal, type Intro, type Kind } from "@10rota/shared";
import { AppWindow, Briefcase, Building2, GraduationCap, HeartPulse, PartyPopper, Shapes, Shirt, Sofa, Sparkles, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { useId } from "react";
import { Button, Input, Picks, TextArea } from "@/components/ui";
import type { Answer } from "@/lib/server";
import { useForm } from "@/lib/use-form";
import { Problem } from "./gate";

const ICON: Record<Kind, LucideIcon> = {
  furniture: Sofa,
  fashion: Shirt,
  food: UtensilsCrossed,
  beauty: Sparkles,
  software: AppWindow,
  services: Briefcase,
  health: HeartPulse,
  education: GraduationCap,
  property: Building2,
  events: PartyPopper,
  other: Shapes,
};
const GOAL_CHOICES = GOALS.map((g) => ({ value: g, label: GOAL_NAME[g] }));

/** What the business is and what it wants, which decides what its posts talk about and how they end. */
export function IntroForm({ first, save, onSave }: { first: { name: string; kind: Kind | ""; goal: Goal | "" }; save: string; onSave: (intro: Intro) => Promise<Answer<unknown>> }) {
  const id = useId();
  const f = useForm(introSchema, first, onSave);
  return (
    <form className="stack" {...f.props}>
      {f.problem && <Problem>{f.problem}</Problem>}
      <Input label="Business name" placeholder="Ada Homes" autoComplete="organization" maxLength={120} {...f.text("name")} />
      <fieldset className="field" aria-describedby={f.errors.kind ? `${id}-e` : undefined}>
        <legend>What kind of business is it?</legend>
        <div className="kinds">
          {KINDS.map((k) => {
            const Icon = ICON[k];
            return (
              <label key={k}>
                <input type="radio" name={id} checked={f.form.kind === k} onChange={() => f.set("kind", k)} />
                <span>
                  <Icon />
                  {KIND_NAME[k]}
                </span>
              </label>
            );
          })}
        </div>
        {f.errors.kind && (
          <p className="err" id={`${id}-e`}>
            {f.errors.kind}
          </p>
        )}
      </fieldset>
      <Picks label="What should your posts do?" options={GOAL_CHOICES} value={f.form.goal ? [f.form.goal] : []} error={f.errors.goal} onChange={([g]) => g && f.set("goal", g)} />
      <Button type="submit" look="go" className="big" busy={f.busy}>
        {save}
      </Button>
    </form>
  );
}

/** `site` is false where the website has its own place on the page. */
export function AboutForm({ kind, about, website, save, site = true, onSave }: { kind: Kind; about: string; website: string; save: string; site?: boolean; onSave: (a: { about: string; website: string }) => Promise<Answer<unknown>> }) {
  const f = useForm(aboutSchema, { about, website }, onSave);
  const { onChange, ...text } = f.text("about");
  return (
    <form className="stack" {...f.props}>
      {f.problem && <Problem>{f.problem}</Problem>}
      <TextArea label="What do you do, and who for?" placeholder={KIND_EXAMPLE[kind]} hint="Write it the way you’d tell a friend." maxLength={600} {...text} onChange={(e) => onChange({ target: { value: e.target.value } })} />
      {site && <Input label="Website, if you have one" placeholder="dosinex.com" inputMode="url" autoComplete="url" maxLength={200} {...f.text("website")} />}
      <Button type="submit" look="go" className="big" busy={f.busy}>
        {save}
      </Button>
    </form>
  );
}
