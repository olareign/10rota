"use client";

import { LOOKS, LOOK_NAME, signUpSchema, type Action, type Kind, type Me, type Workspace } from "@10rota/shared";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input, PasswordInput, useTalk } from "@/components/ui";
import { act, signUp } from "@/lib/actions";
import { ask } from "@/lib/ask";
import { newKey } from "@/lib/new-key";
import type { Answer } from "@/lib/server";
import { useForm } from "@/lib/use-form";
import { AboutForm, IntroForm } from "./about";
import { CodeForm } from "./code";
import { Problem } from "./gate";
import { SampleButton } from "./sample";
import { SignOut } from "./sign-out";
import { LookForm } from "./staffer";

type Joined = { email: string; name: string; emailed: "sent" | "failed" | "off" };

function SignUp({ onDone }: { onDone: (j: Joined) => void }) {
  const f = useForm(signUpSchema, { person: "", name: "", email: "", password: "", agree: false }, async (data) => {
    const got = await signUp(data);
    if (got.ok) onDone({ email: data.email, name: data.name, emailed: got.data.emailed ?? "off" });
    return got;
  });
  return (
    <form className="stack soft" {...f.props}>
      <div>
        <h1>See your first post</h1>
        <p className="soft-text">Free to try. No card needed.</p>
      </div>
      {f.problem && <Problem>{f.problem}</Problem>}
      <Input label="Your name" placeholder="Ada Obi" autoComplete="name" maxLength={80} {...f.text("person")} />
      <Input label="Business name" placeholder="Ada Homes" autoComplete="organization" maxLength={120} {...f.text("name")} />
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
        Start free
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

const SETUP = ["business", "about", "staff"] as const;
type Step = "sign" | "code" | (typeof SETUP)[number] | "back";
const TITLE = {
  business: ["Introduce your business", "Your posts are made to fit it."],
  about: ["What makes it yours?", "A sentence or two is enough."],
  staff: ["Meet your social media manager", "Choose a face and a name."],
} as const;

/** Someone who stopped halfway carries on where they were. */
const firstStep = (me: Me | null, ws: Workspace | null): Step =>
  !me ? "sign" : !me.confirmed ? "code" : !ws || ws.business.goal ? "back" : "business";

export function StartFlow({ me, ws, open }: { me: Me | null; ws: Workspace | null; open: boolean }) {
  const router = useRouter();
  const { toast } = useTalk();
  // Kept from the first moment: signing up here must carry on to the next step, not start again when the page redraws.
  const [step, setStep] = useState<Step>(() => firstStep(me, ws));
  const [joined, setJoined] = useState<Joined>({ email: me?.confirming ?? me?.email ?? "", name: ws?.business.name ?? "", emailed: "sent" });
  const [kind, setKind] = useState<Kind>(ws?.business.kind ?? "other");
  const app = () => router.push("/app");
  const save = async (action: Action, next: () => void): Promise<Answer<unknown>> => {
    const got = await act(action, newKey());
    if (got.ok) next();
    return got;
  };

  if (step === "back")
    return (
      <div className="stack soft">
        <h1>Welcome back</h1>
        <p className="soft-text" style={{ overflowWrap: "anywhere" }}>
          You’re signed in as {joined.email}.
        </p>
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
          <SignUp
            onDone={(j) => {
              setJoined(j);
              setStep(j.emailed === "off" ? "business" : "code");
            }}
          />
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
  const after = () => setStep(ws?.business.goal ? "back" : "business");
  if (step === "code")
    return (
      <CodeForm email={joined.email} failed={joined.emailed === "failed"} onDone={after}>
        <Button look="bare" onClick={after}>
          Do this later
        </Button>
      </CodeForm>
    );

  const at = SETUP.indexOf(step);
  const next = () => (SETUP[at + 1] ? setStep(SETUP[at + 1]!) : app());
  return (
    <div className="stack soft" key={step}>
      <div>
        <div className="steps-bar" role="img" aria-label={`Step ${at + 1} of ${SETUP.length}`}>
          {SETUP.map((s, i) => (
            <i key={s} className={i <= at ? "on" : ""} />
          ))}
        </div>
        <h1>{TITLE[step][0]}</h1>
        <p className="soft-text">{TITLE[step][1]}</p>
      </div>
      {step === "business" ? (
        <IntroForm
          first={{ name: joined.name, kind: "", goal: "" }}
          save="Next"
          onSave={(intro) =>
            save({ type: "business.intro", ...intro }, () => {
              setKind(intro.kind);
              next();
            })
          }
        />
      ) : step === "about" ? (
        <AboutForm kind={kind} about="" website="" save="Next" onSave={(a) =>
            save({ type: "business.about", ...a }, () => {
              // The staff start on the first post now, while the owner chooses their face. Home carries on if this doesn't finish.
              void ask("/me/write", { type: "next" });
              next();
            })
          } />
      ) : (
        <LookForm
          look={LOOKS[0]}
          name={LOOK_NAME[LOOKS[0]]}
          save="See my first post"
          onSave={async (look, name) => {
            const got = await save({ type: "staff.look", look, name }, app).catch(() => null);
            if (!got?.ok) toast(got?.error ?? "We couldn’t reach 10rota. Check your connection and try again.");
          }}
        />
      )}
      <Button look="bare" onClick={next}>
        Skip for now
      </Button>
    </div>
  );
}
