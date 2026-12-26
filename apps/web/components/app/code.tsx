"use client";

import { changeEmailSchema, codeSchema, type Me } from "@10rota/shared";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Art, Button, Input, useTalk } from "@/components/ui";
import { changeEmail, confirmCode, sendCode } from "@/lib/actions";
import { useForm } from "@/lib/use-form";
import { Problem } from "./gate";
import { SignOut } from "./sign-out";

const LOST = "We couldn’t reach 10rota. Check your connection and try again.";

/** Enter the six numbers from the email. `email` is where they went. */
export function CodeForm({ email: first, admin, failed, onDone, children }: { email: string; admin?: boolean; failed?: boolean; onDone: () => void; children?: ReactNode }) {
  const { toast } = useTalk();
  const [email, setEmail] = useState(first);
  const [fixing, setFixing] = useState(false);
  const f = useForm(codeSchema, { code: "" }, async (data) => {
    const got = await confirmCode(data);
    if (got.ok) onDone();
    return got;
  });
  const { onChange, onBlur, ...code } = f.text("code");
  void onBlur;
  if (fixing)
    return (
      <FixEmail
        onBack={() => setFixing(false)}
        onSent={(to) => {
          setEmail(to);
          setFixing(false);
          f.set("code", "");
        }}
      />
    );
  return (
    <form className="stack soft" {...f.props}>
      <Art name="mail-48" size={52} />
      <div>
        <h1>{admin ? "Enter your sign-in code" : "Check your email"}</h1>
        <p className="soft-text" style={{ overflowWrap: "anywhere" }}>
          We sent 6 numbers to <b>{email}</b>.
        </p>
      </div>
      {failed && <Problem>That email didn’t go out. Check the address, then send a new code.</Problem>}
      {f.problem && <Problem>{f.problem}</Problem>}
      <Input
        label="Your code"
        placeholder="000000"
        inputMode="numeric"
        autoComplete="one-time-code"
        className="code"
        maxLength={12}
        autoFocus
        {...code}
        // People paste it with spaces around it.
        onChange={(e) => onChange({ target: { value: e.target.value.replace(/\D/g, "").slice(0, 6) } })}
      />
      <Button type="submit" look="go" className="big" busy={f.busy}>
        {admin ? "Sign in" : "Confirm my email"}
      </Button>
      <div className="acts">
        <Button
          look="bare"
          onClick={async () => {
            const got = await sendCode().catch(() => null);
            toast(got ? (got.ok ? "New code sent. Use the newest email." : got.error) : LOST);
          }}
        >
          Send a new code
        </Button>
        {admin ? (
          <SignOut look="bare" />
        ) : (
          <Button look="bare" onClick={() => setFixing(true)}>
            Wrong address?
          </Button>
        )}
        {children}
      </div>
    </form>
  );
}

function FixEmail({ onBack, onSent }: { onBack: () => void; onSent: (email: string) => void }) {
  const f = useForm(changeEmailSchema.pick({ email: true }), { email: "" }, async (data) => {
    const got = await changeEmail(data);
    if (got.ok) onSent(got.data.email);
    return got;
  });
  return (
    <form className="stack soft" {...f.props}>
      <div>
        <h1>Use another email</h1>
        <p className="soft-text">We’ll send a new code there.</p>
      </div>
      {f.problem && <Problem>{f.problem}</Problem>}
      <Input label="Email" type="email" inputMode="email" placeholder="ada@example.com" autoComplete="email" maxLength={254} autoFocus {...f.text("email")} />
      <Button type="submit" look="go" className="big" busy={f.busy}>
        Send the code
      </Button>
      <Button look="bare" onClick={onBack}>
        Back
      </Button>
    </form>
  );
}

/** The page someone is sent to when a code is what stands between them and theirs. */
export function ConfirmPage({ me }: { me: Me }) {
  const router = useRouter();
  const admin = me.role === "admin";
  return <CodeForm email={me.confirming ?? me.email ?? ""} admin={admin} onDone={() => router.push(admin ? "/admin" : "/app")} />;
}
