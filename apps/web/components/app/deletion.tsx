"use client";

import { deleteMineSchema, forgotSchema, type Me } from "@10rota/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Art, Button, Input, PasswordInput, useTalk } from "@/components/ui";
import { askDeletion, confirmDeletion, deleteMine } from "@/lib/actions";
import { useForm } from "@/lib/use-form";
import { Problem } from "./gate";

const LOST = "We couldn’t reach 10rota. Check your connection and try again.";
const answer = (code: string) => `/delete-my-data/${code}`;

export function AskDeletion() {
  const [done, setDone] = useState(false);
  const f = useForm(forgotSchema, { email: "" }, async (data) => {
    const got = await askDeletion(data);
    setDone(got.ok);
    return got;
  });
  if (done)
    return (
      <div className="card stack soft" role="status">
        <Art name="checkmark-circle-48" size={44} />
        <h2>Check your email</h2>
        <p>If that email has an account, a link is on its way. It works for a day. Look in your spam folder too.</p>
        <p className="soft-text">Nothing is deleted until you open it and say yes.</p>
      </div>
    );
  return (
    <form className="card stack" {...f.props}>
      {f.problem && <Problem>{f.problem}</Problem>}
      <Input label="Your 10rota email" type="email" inputMode="email" placeholder="ada@example.com" autoComplete="email" maxLength={254} {...f.text("email")} />
      <Button type="submit" look="go" className="big" busy={f.busy}>
        Send me the link
      </Button>
    </form>
  );
}

const SURE = { title: "Delete everything?", text: "Your account, business, posts, leads and photos go for good. We can’t bring them back.", yes: "Delete everything" };

/** Behind the link we emailed. Opening it does nothing by itself, because mail programs open links to check them. */
export function ConfirmDeletion() {
  const router = useRouter();
  const { confirm } = useTalk();
  const [problem, setProblem] = useState("");
  return (
    <>
      {problem && <Problem>{problem}</Problem>}
      <div className="acts pair">
        <Link className="b big" href="/">
          Keep it
        </Link>
        <Button
          look="go"
          className="big"
          onClick={async () => {
            setProblem("");
            const token = location.hash.slice(1);
            if (token.length < 20) return setProblem("This link isn’t complete. Open it again from the email.");
            if (!(await confirm(SURE))) return;
            const got = await confirmDeletion({ token }).catch(() => null);
            if (got?.ok) router.replace(answer(got.data.code));
            else setProblem(got ? got.error : LOST);
          }}
        >
          Delete everything
        </Button>
      </div>
    </>
  );
}

/** On the owner's own account page. */
export function DeleteAccount({ me }: { me: Me }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="card stack">
      <div>
        <h2>Delete your account</h2>
        <p className="soft-text">Everything goes for good: your business, posts, leads and photos.</p>
      </div>
      {open ? <DeleteForm sample={!me.email} onClose={() => setOpen(false)} /> : <Button onClick={() => setOpen(true)}>Delete my account</Button>}
    </section>
  );
}

const withPassword = deleteMineSchema.refine((x) => x.password, { path: ["password"], message: "Enter your password" });
function DeleteForm({ sample, onClose }: { sample: boolean; onClose: () => void }) {
  const router = useRouter();
  const { confirm } = useTalk();
  const f = useForm(sample ? deleteMineSchema : withPassword, { password: "" }, async (data) => {
    if (!(await confirm(SURE))) return { ok: true, data: null };
    const got = await deleteMine(data);
    if (got.ok) router.replace(answer(got.data.code));
    return got;
  });
  return (
    <form className="stack" {...f.props}>
      {f.problem && <Problem>{f.problem}</Problem>}
      {sample ? <p className="soft-text">This only deletes your copy of the sample shop.</p> : <PasswordInput label="Your password" placeholder="To check it’s you" autoComplete="current-password" maxLength={128} {...f.text("password")} />}
      <div className="acts pair">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" look="go" busy={f.busy}>
          Delete everything
        </Button>
      </div>
    </form>
  );
}
