"use client";

import { KINDS, KIND_NAME, signUpSchema, type Kind } from "@tenrota/shared";
import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Art, Button, Input, Logo, PasswordInput, Picks, ThemeButton, useTalk } from "@/components/ui";
import { send, start, useWorkspace } from "@/lib/workspace";
import { HoursForm } from "./hours";
import { SampleButton } from "./sample";
import { SellsForm } from "./sells";

type Form = { name: string; kind: Kind | ""; email: string; password: string; agree: boolean };
type Errors = Partial<Record<keyof Form, string | undefined>>;
const KIND_CHOICES = KINDS.map((k) => ({ value: k, label: KIND_NAME[k] }));

function SignUp({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState<Form>({ name: "", kind: "", email: "", password: "", agree: false });
  const [errors, setErrors] = useState<Errors>({});
  const box = useRef<HTMLFormElement>(null);

  const check = (next: Form) => {
    const r = signUpSchema.safeParse(next);
    const found: Errors = {};
    if (!r.success) for (const i of r.error.issues) found[i.path[0] as keyof Form] ??= i.message;
    return { r, found };
  };
  /** Shows a problem when someone leaves the field, and clears it the moment it is right. */
  const leave = (k: keyof Form) => form[k] !== "" && setErrors({ ...errors, [k]: check(form).found[k] });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    const next = { ...form, [k]: v };
    setForm(next);
    if (errors[k]) setErrors({ ...errors, [k]: check(next).found[k] });
  };
  const text = (k: "name" | "email" | "password") => ({
    name: k,
    value: form[k],
    error: errors[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value),
    onBlur: () => leave(k),
  });
  return (
    <form
      ref={box}
      className="stack soft"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const { r, found } = check(form);
        setErrors(found);
        if (!r.success) {
          requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('[aria-invalid="true"], [aria-describedby$="-e"] input')?.focus());
          return;
        }
        // The password is checked and then dropped: this preview has no accounts to sign in to.
        start({ name: r.data.name, kind: r.data.kind });
        onDone();
      }}
    >
      <div>
        <h1>See your first post</h1>
        <p className="soft-text">Free to try. No card needed.</p>
      </div>
      <Input label="Business name" placeholder="Ada Homes" autoComplete="organization" maxLength={120} {...text("name")} />
      <Picks label="What do you do?" options={KIND_CHOICES} value={form.kind ? [form.kind] : []} error={errors.kind} onChange={([k]) => k && set("kind", k)} />
      <Input label="Email" type="email" inputMode="email" placeholder="ada@example.com" autoComplete="email" maxLength={254} {...text("email")} />
      <PasswordInput label="Password" placeholder="At least 10 characters" autoComplete="new-password" maxLength={128} {...text("password")} />
      <div>
        <label className="check">
          <input type="checkbox" checked={form.agree} aria-invalid={!!errors.agree} onChange={(e) => set("agree", e.target.checked)} />
          <span>
            I agree to the{" "}
            <Link className="link" href="/terms">
              terms and privacy
            </Link>
          </span>
        </label>
        {errors.agree && <p className="err">{errors.agree}</p>}
      </div>
      <button className="b go big">
        Show me my post
        <ArrowRight />
      </button>
      <p className="small soft-text">This is a preview. Your email and password aren’t saved or sent anywhere.</p>
    </form>
  );
}

export function StartFlow() {
  const ws = useWorkspace();
  const router = useRouter();
  const { confirm } = useTalk();
  const [step, setStep] = useState<"sign" | "sells" | "hours">("sign");
  const [again, setAgain] = useState(false);
  const app = () => router.push("/app");
  const mine = step === "sign" && !again && ws && !ws.demo ? ws : null;

  return (
    <div className="gate">
      <main className="gate-form">
        <div className="gate-top">
          <Link href="/" aria-label="Tenrota home">
            <Logo />
          </Link>
          <ThemeButton />
        </div>
        {mine ? (
          <div className="stack soft">
            <h1>Welcome back</h1>
            <p className="soft-text">{mine.business.name} is on this device.</p>
            <Button look="go" className="big" onClick={app}>
              Carry on
              <ArrowRight />
            </Button>
            <Button
              onClick={async () => {
                if (await confirm({ title: "Start a new business?", text: `It replaces ${mine.business.name} on this device once you finish.`, yes: "Start new" })) setAgain(true);
              }}
            >
              Start a new business
            </Button>
          </div>
        ) : step === "sign" ? (
          <>
            <SignUp onDone={() => setStep("sells")} />
            <div className="or">
              <span>or</span>
            </div>
            <SampleButton />
          </>
        ) : (
          <div className="stack soft" key={step}>
            <div>
              <p className="soft-text small">{step === "sells" ? "1 of 2" : "2 of 2"}, optional</p>
              <h1>{step === "sells" ? "Help us sound like you" : "When should your staff work?"}</h1>
            </div>
            {step === "sells" ? (
              <SellsForm
                sells=""
                onSave={(sells) => {
                  send({ type: "business.sells", sells });
                  setStep("hours");
                }}
              />
            ) : (
              ws && (
                <HoursForm
                  hours={ws.social.hours}
                  onSave={(hours) => {
                    send({ type: "staff.hours", hours });
                    app();
                  }}
                  save="Save and see my post"
                />
              )
            )}
            <Button look="bare" onClick={() => (step === "sells" ? setStep("hours") : app())}>
              Skip for now
            </Button>
          </div>
        )}
      </main>
      <aside className="gate-art">
        <Image src="/photos/shop.jpg" alt="" fill sizes="50vw" priority />
        <div className="card">
          <Art name="shield-checkmark-48" size={40} />
          <p>
            <b>You stay the boss.</b> Nothing goes out until you approve it.
          </p>
        </div>
      </aside>
    </div>
  );
}
