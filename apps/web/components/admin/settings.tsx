"use client";

import { settingsSchema, showPosts, type Settings } from "@10rota/shared";
import { Problem } from "@/components/app/gate";
import { Button, Input, useTalk } from "@/components/ui";
import { saveSettings } from "@/lib/actions";
import { useForm } from "@/lib/use-form";

export function SettingsForm({ now }: { now: Settings }) {
  const { confirm, toast } = useTalk();
  const f = useForm(settingsSchema, { freePosts: String(now.freePosts), signUpsOpen: now.signUpsOpen }, async (data) => {
    const text = `New businesses get ${showPosts(data.freePosts)} free. ${data.signUpsOpen ? "Anyone can join." : "Nobody new can join."}`;
    if (!(await confirm({ title: "Save these settings?", text, yes: "Save" }))) return { ok: true, data: null };
    const got = await saveSettings(data);
    if (got.ok) toast(got.data.said);
    return got;
  });
  return (
    <form className="card stack" {...f.props}>
      {f.problem && <Problem>{f.problem}</Problem>}
      <Input label="Free posts for a new business" placeholder="3" inputMode="numeric" maxLength={3} hint="Businesses that already joined keep what they have." {...f.text("freePosts")} />
      <label className="check">
        <input type="checkbox" checked={f.form.signUpsOpen} onChange={(e) => f.set("signUpsOpen", e.target.checked)} />
        <span>New businesses can join</span>
      </label>
      <Button type="submit" look="go" busy={f.busy}>
        Save settings
      </Button>
    </form>
  );
}
