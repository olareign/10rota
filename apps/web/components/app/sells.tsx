"use client";

import { sellsSchema } from "@tenrota/shared";
import { useState } from "react";
import { Button, TextArea } from "@/components/ui";

export function SellsForm({ sells, onSave }: { sells: string; onSave: (sells: string) => void }) {
  const [text, setText] = useState(sells);
  const [error, setError] = useState<string>();
  return (
    <div className="stack">
      <TextArea
        label="What do you sell?"
        placeholder="Sofas and chairs, made to order in Lagos"
        hint="A sentence is enough. Your posts will use it."
        maxLength={400}
        value={text}
        error={error}
        onChange={(e) => {
          setText(e.target.value);
          setError(undefined);
        }}
      />
      <Button
        look="go"
        onClick={() => {
          const ok = sellsSchema.safeParse(text);
          if (ok.success) onSave(ok.data);
          else setError(ok.error.issues[0]?.message);
        }}
      >
        Save
      </Button>
    </div>
  );
}
