"use client";

import { FIRST_HOURS, KINDS, KIND_NAME, signUpSchema, type Action, type Kind } from "@10rota/shared";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input, PasswordInput, Picks, useTalk } from "@/components/ui";
import { act, signUp } from "@/lib/actions";
import { newKey } from "@/lib/new-key";
import { useForm } from "@/lib/use-form";
import { Problem } from "./gate";
import { HoursForm } from "./hours";
import { SampleButton } from "./sample";
import { SellsForm } from "./sells";
import { SignOut } from "./sign-out";

const KIND_CHOICES = KINDS.map((k) => ({ value: k, label: KIND_NAME[k] }));

function SignUp({ onDone }: { onDone: () => void }) {
  const f = useForm(signUpSchema, { name: "", kind: "" as Kind | "", email: "", password: "", agree: false }, async (data) => {
    const got = await signUp(data);
    if (got.ok) onDone();
    return got;
  });
  return (
    <form className="stack soft" {...f.props}>
      <div>
        <h1>See your first post</h1>
        <p className="soft-text">Free to try. No card needed.</p>
      </div>
      {f.problem && <Problem>{f.problem}</Problem>}
      <Input label="Business name" placeholder="Ada Homes" autoComplete="organization" maxLength={120} {...f.text("name")} />
      <Picks label="What do you do?" options={KIND_CHOICES} value={f.form.kind ? [f.form.kind] : []} error={f.errors.kind} onChange={([k]) => k && f.set("kind", k)} />
      <Input label="Email" type="email" inputMode="email" placeholder="ada@example.com" autoComplete="email" maxLength={254} {...f.text("email")} />
      <PasswordInput label="Password" placeholder="At least 10 characters" autoComplete="new-password" maxLength={128} {...f.text("password")} />
      <div>
        <label className="check">
          <input type="checkbox" checked={f.form.agree} aria-invalid={!!f.errors.agree} onChange={(e) => f.set("agree", e.target.checked)} />
          <span>
            I agree to the{" "}
            <Link className="link" href="/terms">
              terms and privacy
            </Link>
          </span>
        </label>
        {f.errors.agree && <p className="err">{f.errors.agree}</p>}
      </div>
      <Button type="submit" look="go" className="big" busy={f.busy}>
        Show me my post
        <ArrowRight />
      </Button>
      <p className="soft-text">
        Already with us?{" "}
        <Link className="link" href="/sign-in">
          Sign in
        </Link>
      </p>
    </form>
  );
}

export function StartFlow({ signedInAs, open }: { signedInAs: string | null; open: boolean }) {
  const router = useRouter();
  const { toast } = useTalk();
  // Kept from the first moment: signing up here must carry on to the next step, not turn into "welcome back".
  const [mine] = useState(signedInAs);
  const [step, setStep] = useState<"sign" | "sells" | "hours">("sign");
  const app = () => router.push("/app");
  const save = async (action: Action, next: () => void) => {
    const got = await act(action, newKey()).catch(() => null);
    if (got?.ok) next();
    else toast(got?.error ?? "We couldn’t reach 10rota. Check your connection and try again.");
  };

  if (mine)
    return (
      <div className="stack soft">
        <h1>Welcome back</h1>
        <p className="soft-text">You’re signed in as {mine}.</p>
        <Button look="go" className="big" onClick={app}>
          Carry on
          <ArrowRight />
        </Button>
        <SignOut />
      </div>
    );
  if (step === "sign")
    return (
      <>
        {open ? (
          <SignUp onDone={() => setStep("sells")} />
        ) : (
          <div className="stack soft">
            <h1>We’ll open again soon</h1>
            <p className="soft-text">We’re not taking new businesses right now. You can still look around the sample shop.</p>
          </div>
        )}
        <div className="or">
          <span>or</span>
        </div>
        <SampleButton />
      </>
    );
  return (
    <div className="stack soft" key={step}>
      <div>
        <p className="soft-text small">{step === "sells" ? "1 of 2" : "2 of 2"}, optional</p>
        <h1>{step === "sells" ? "Help us sound like you" : "When should your staff work?"}</h1>
      </div>
      {step === "sells" ? (
        <SellsForm sells="" onSave={(sells) => save({ type: "business.sells", sells }, () => setStep("hours"))} />
      ) : (
        <HoursForm hours={FIRST_HOURS} onSave={(hours) => save({ type: "staff.hours", hours }, app)} save="Save and see my post" />
      )}
      <Button look="bare" onClick={() => (step === "sells" ? setStep("hours") : app())}>
        Skip for now
      </Button>
    </div>
  );
}
