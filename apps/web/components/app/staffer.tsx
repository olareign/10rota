"use client";

import { LOOKS, LOOK_NAME, staffNameSchema, type Look } from "@10rota/shared";
import Image from "next/image";
import { useId, useState } from "react";
import { Button, Input } from "@/components/ui";

/** A member of staff, who breathes and looks around while working and rests when paused. */
export const Staffer = ({ look, size = 56, resting }: { look: Look; size?: number; resting?: boolean }) => (
  <span className={resting ? "staff-face resting" : "staff-face"} style={{ width: size, height: size }}>
    <Image src={`/staff/${look}.webp`} alt="" width={size * 2} height={size * 2} unoptimized />
  </span>
);

export function LookForm({ look: first, name: called, save = "Save", onSave, onCancel }: { look: Look; name: string; save?: string; onSave: (look: Look, name: string) => unknown; onCancel?: () => void }) {
  const id = useId();
  const [look, setLook] = useState(first);
  const [name, setName] = useState(called);
  const [error, setError] = useState<string>();
  return (
    <div className="stack look-form">
      <div className="look-now">
        <Staffer key={look} look={look} size={132} />
        <p>
          Hi, I’m <b>{name.trim() || "…"}</b>. I’ll make your posts.
        </p>
      </div>
      <fieldset className="field">
        <legend className="vh">Choose a face</legend>
        <div className="looks">
          {LOOKS.map((l) => (
            <label key={l}>
              <input
                type="radio"
                name={id}
                aria-label={`${l.startsWith("woman") ? "Woman" : "Man"}, ${LOOK_NAME[l]}`}
                checked={look === l}
                onChange={() => {
                  // The name follows the face until the owner has chosen their own.
                  if (name === LOOK_NAME[look]) setName(LOOK_NAME[l]);
                  setLook(l);
                }}
              />
              <Staffer look={l} size={64} />
            </label>
          ))}
        </div>
      </fieldset>
      <Input
        label="Their name"
        placeholder="Amara"
        autoComplete="off"
        maxLength={30}
        value={name}
        error={error}
        onChange={(e) => {
          setName(e.target.value);
          setError(undefined);
        }}
      />
      <div className={onCancel ? "acts pair" : "acts whole"}>
        <Button
          look="go"
          onClick={() => {
            const ok = staffNameSchema.safeParse(name);
            if (ok.success) return onSave(look, ok.data);
            setError(ok.error.issues[0]?.message);
          }}
        >
          {save}
        </Button>
        {onCancel && <Button onClick={onCancel}>Cancel</Button>}
      </div>
    </div>
  );
}
