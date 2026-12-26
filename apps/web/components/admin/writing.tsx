"use client";

import { QUALITIES, QUALITY, writingSchema, type Writing } from "@10rota/shared";
import { useId } from "react";
import { Problem } from "@/components/app/gate";
import { Button, Input, useTalk } from "@/components/ui";
import { saveWriting } from "@/lib/actions";
import { useForm } from "@/lib/use-form";

export function WritingForm({ now }: { now: Writing }) {
  const id = useId();
  const { confirm, toast } = useTalk();
  const f = useForm(writingSchema, { on: now.on, quality: now.quality, monthly: `$${now.monthly}`, asksADay: String(now.asksADay) }, async (next) => {
    const text = next.on ? `${QUALITY[next.quality].name} quality, up to $${next.monthly} a month and ${next.asksADay} asks a day for each business.` : "Staff stop writing everywhere. Posts come from ready-made ideas.";
    if (!(await confirm({ title: next.on ? "Save these settings?" : "Switch writing off?", text, yes: next.on ? "Save" : "Switch off" }))) return { ok: true, data: null };
    const got = await saveWriting(next);
    if (got.ok) toast(got.data.said);
    return got;
  });
  return (
    <form className="card stack" {...f.props}>
      {f.problem && <Problem>{f.problem}</Problem>}
      <label className="check">
        <input type="checkbox" checked={f.form.on} onChange={(e) => f.set("on", e.target.checked)} />
        <span>
          <b>Staff can write</b>
        </span>
      </label>
      <fieldset className="field">
        <legend>Quality</legend>
        <div className="kinds three">
          {QUALITIES.map((q) => (
            <label key={q}>
              <input type="radio" name={id} checked={f.form.quality === q} onChange={() => f.set("quality", q)} />
              <span>
                <b>{QUALITY[q].name}</b>
                <small>{QUALITY[q].line}</small>
                <small>{QUALITY[q].cost}</small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="two">
        <Input label="Most to spend a month" placeholder="$20" inputMode="decimal" maxLength={9} {...f.text("monthly")} />
        <Input label="Asks a day, each business" placeholder="20" inputMode="numeric" maxLength={3} {...f.text("asksADay")} />
      </div>
      <Button type="submit" look="go" busy={f.busy}>
        Save
      </Button>
    </form>
  );
}
