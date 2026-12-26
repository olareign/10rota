"use client";

import { forgotSchema, newPasswordSchema, signInSchema } from "@10rota/shared";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Art, Button, Input, PasswordInput } from "@/components/ui";
import { forgot, newPassword, signIn } from "@/lib/actions";
import { useForm } from "@/lib/use-form";
import { Problem } from "./gate";

const EMAIL = { label: "Email", type: "email", inputMode: "email", placeholder: "ada@example.com", autoComplete: "email", maxLength: 254 } as const;

export function SignInForm() {
  const router = useRouter();
  const f = useForm(signInSchema, { email: "", password: "" }, async (data) => {
    const got = await signIn(data);
    if (got.ok) router.push(got.data.role === "admin" ? "/admin" : "/app");
    return got;
  });
  return (
    <form className="stack soft" {...f.props}>
      <div>
        <h1>Welcome back</h1>
        <p className="soft-text">Sign in to see your posts and leads.</p>
      </div>
      {f.problem && <Problem>{f.problem}</Problem>}
      <Input {...EMAIL} {...f.text("email")} />
      <PasswordInput label="Password" placeholder="Your password" autoComplete="current-password" maxLength={128} {...f.text("password")} />
      <Button type="submit" look="go" className="big" busy={f.busy}>
        Sign in
        <ArrowRight />
      </Button>
      <p className="soft-text">
        <Link className="link" href="/forgot">
          Forgot your password?
        </Link>
      </p>
      <p className="soft-text">
        New here?{" "}
        <Link className="link" href="/start">
          Start free
        </Link>
      </p>
    </form>
  );
}

const Finished = ({ title, text, href, words }: { title: string; text: string; href: string; words: string }) => (
  <div className="stack soft" role="status">
    <Art name="checkmark-circle-48" size={52} />
    <h1>{title}</h1>
    <p className="soft-text">{text}</p>
    <Link className="b go big" href={href}>
      {words}
    </Link>
  </div>
);

export function ForgotForm() {
  const [done, setDone] = useState(false);
  const f = useForm(forgotSchema, { email: "" }, async (data) => {
    const got = await forgot(data);
    setDone(got.ok);
    return got;
  });
  if (done) return <Finished title="Check your email" text="If that email has an account, a link to choose a new password is on its way. It works for an hour. Look in your spam folder too." href="/sign-in" words="Back to sign in" />;
  return (
    <form className="stack soft" {...f.props}>
      <div>
        <h1>Forgot your password?</h1>
        <p className="soft-text">Tell us your email and we’ll send you a link to choose a new one.</p>
      </div>
      {f.problem && <Problem>{f.problem}</Problem>}
      <Input {...EMAIL} {...f.text("email")} />
      <Button type="submit" look="go" className="big" busy={f.busy}>
        Send me a link
      </Button>
      <p className="soft-text">
        <Link className="link" href="/sign-in">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}

const passwordOnly = newPasswordSchema.pick({ password: true });
export function NewPasswordForm() {
  const [done, setDone] = useState(false);
  const f = useForm(passwordOnly, { password: "" }, async ({ password }) => {
    const token = location.hash.slice(1);
    if (token.length < 20) return { ok: false, status: 400, error: "This link isn’t complete. Open it again from the message you were sent." };
    const got = await newPassword({ token, password });
    if (got.ok) history.replaceState(null, "", location.pathname);
    setDone(got.ok);
    return got;
  });
  if (done) return <Finished title="Your password is set" text="You’ve been signed out everywhere else, to keep you safe." href="/sign-in" words="Sign in" />;
  return (
    <form className="stack soft" {...f.props}>
      <div>
        <h1>Choose a password</h1>
        <p className="soft-text">Then you can sign in with it.</p>
      </div>
      {f.problem && <Problem>{f.problem}</Problem>}
      <PasswordInput label="New password" placeholder="At least 10 characters" autoComplete="new-password" maxLength={128} {...f.text("password")} />
      <Button type="submit" look="go" className="big" busy={f.busy}>
        Save password
      </Button>
    </form>
  );
}
