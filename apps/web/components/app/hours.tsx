"use client";

import { hoursSchema, showClock, showDays, type Hours } from "@10rota/shared";
import { useId, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label, value) => ({ value, label }));
const WEEK = [...DAYS.slice(1), DAYS[0]!];
/** How far down the day an hour is, for drawing it. */
const down = (hhmm: string) => (parseInt(hhmm, 10) / 24) * 100;
const TIMES = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`);

export function HoursForm({ hours, onSave, save = "Save hours" }: { hours: Hours; onSave: (h: Hours) => unknown; save?: string }) {
  const [now, setNow] = useState(hours);
  const id = useId();
  const check = hoursSchema.safeParse(now);
  const problem = (path: string) => (check.success ? undefined : check.error.issues.find((i) => i.path[0] === path)?.message);
  return (
    <div className="stack">
      <fieldset className="field" aria-describedby={id + "sum"}>
        <legend className="vh">Working days</legend>
        <div className="week" style={{ "--from": `${down(now.start)}%`, "--to": `${100 - Math.max(down(now.start), down(now.end))}%` } as CSSProperties}>
          {WEEK.map(({ value, label }) => (
            <label key={value}>
              <input
                type="checkbox"
                checked={now.days.includes(value)}
                onChange={() => setNow({ ...now, days: (now.days.includes(value) ? now.days.filter((d) => d !== value) : [...now.days, value]).sort() })}
              />
              {label}
              <i />
            </label>
          ))}
        </div>
        <p id={id + "sum"} className={problem("days") ? "err" : "small soft-text"}>
          {problem("days") ?? `${showDays(now.days)}, ${showClock(now.start)} to ${showClock(now.end)}`}
        </p>
      </fieldset>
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
