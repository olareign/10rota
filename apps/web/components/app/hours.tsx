"use client";

import { hoursSchema, showClock, type Hours } from "@10rota/shared";
import { useId, useState } from "react";
import { Button, Picks } from "@/components/ui";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label, value) => ({ value, label }));
const WEEK = [...DAYS.slice(1), DAYS[0]!];
const TIMES = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`);

export function HoursForm({ hours, onSave, save = "Save hours" }: { hours: Hours; onSave: (h: Hours) => unknown; save?: string }) {
  const [now, setNow] = useState(hours);
  const id = useId();
  const check = hoursSchema.safeParse(now);
  const problem = (path: string) => (check.success ? undefined : check.error.issues.find((i) => i.path[0] === path)?.message);
  return (
    <div className="stack">
      <Picks label="Days" many options={WEEK} value={now.days} error={problem("days")} onChange={(days) => setNow({ ...now, days: [...days].sort() })} />
      <div className="two">
        {(["start", "end"] as const).map((k) => (
          <div key={k} className="field">
            <label htmlFor={id + k}>{k === "start" ? "From" : "Until"}</label>
            <select id={id + k} aria-invalid={!!problem(k)} value={now[k]} onChange={(e) => setNow({ ...now, [k]: e.target.value })}>
              {TIMES.map((t) => (
                <option key={t} value={t}>
                  {showClock(t)}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
      {problem("end") && <p className="err">{problem("end")}</p>}
      <Button look="go" disabled={!check.success} onClick={() => onSave(now)}>
        {save}
      </Button>
    </div>
  );
}
