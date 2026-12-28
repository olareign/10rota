"use client";

import { changeEmailSchema, changePasswordSchema, profileSchema, type Me } from "@10rota/shared";
import { Camera, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, Input, PasswordInput, useTalk } from "@/components/ui";
import { changeEmail, changePassword, saveName, savePhoto, signOutOthers } from "@/lib/actions";
import { small } from "@/lib/small-photo";
import { useForm } from "@/lib/use-form";
import { Problem } from "./gate";
import { DeleteAccount } from "./deletion";
import { MyFace } from "./my-face";
import { Head } from "./page-of";
import { SignOut } from "./sign-out";

const LOST = "We couldn’t reach 10rota. Check your connection and try again.";

/** Everything about the person signed in: owner or admin, the same page. */
export function Account({ me }: { me: Me }) {
  return (
    <>
      <Head title="Your account" text={me.email ? "Your details and how you sign in." : "This is the sample shop, so there’s no email or password here."} />
      <div className="cols even">
        <div className="stack">
          <Picture me={me} />
          {me.email && <Name key={me.name} me={me} />}
          {me.email && me.role === "owner" && <DeleteAccount me={me} />}
        </div>
        {!me.email && (
          <div className="stack">
            <Name key={me.name} me={me} />
            <DeleteAccount me={me} />
          </div>
        )}
        {me.email && (
          <div className="stack soft">
            <Email key={`${me.email} ${me.confirming}`} me={me} email={me.email} />
            <Password />
            <Devices />
          </div>
        )}
      </div>
    </>
  );
}

function Picture({ me }: { me: Me }) {
  const router = useRouter();
  const { toast } = useTalk();
  const pick = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const save = async (photo: string | null) => {
    const got = await savePhoto({ photo }).catch(() => null);
    toast(got ? (got.ok ? (photo ? "Picture saved." : "Picture removed.") : got.error) : LOST);
    router.refresh();
  };
  return (
    <section className="card picture">
      <MyFace me={me} size={96} />
      <div>
        <h2>Your picture</h2>
        <p className="soft-text small">Only you can see it for now.</p>
        <div className="acts">
          <Button busy={busy} onClick={() => pick.current?.click()}>
            <Camera />
            {me.photo ? "Change" : "Add a picture"}
          </Button>
          {me.photo && (
            <Button look="bare" onClick={() => save(null)}>
              <Trash2 />
              Remove
            </Button>
          )}
        </div>
      </div>
      <input
        ref={pick}
        type="file"
        accept="image/*"
        hidden
        aria-label="Choose a picture"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          // So the same file can be chosen again.
          e.target.value = "";
          if (!file) return;
          setBusy(true);
          const photo = await small(file);
          if (photo) await save(photo);
          else toast("We couldn’t open that file. Choose a JPG or PNG picture.");
          setBusy(false);
        }}
      />
    </section>
  );
}

function Name({ me }: { me: Me }) {
  const router = useRouter();
  const { toast } = useTalk();
  const f = useForm(profileSchema, { name: me.name }, async (data) => {
    const got = await saveName(data);
    if (got.ok) {
      toast("Name saved.");
      router.refresh();
    }
    return got;
  });
  return (
    <form className="card stack" {...f.props}>
      {f.problem && <Problem>{f.problem}</Problem>}
      <Input label="Your name" placeholder="Ada Obi" autoComplete="name" maxLength={80} {...f.text("name")} />
      <Button type="submit" busy={f.busy} disabled={f.form.name.trim() === me.name}>
        Save name
      </Button>
    </form>
  );
}

function Email({ me, email }: { me: Me; email: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const f = useForm(changeEmailSchema, { email: "", password: "" }, async (data) => {
    const got = await changeEmail(data);
    if (got.ok) router.push("/confirm");
    return got;
  });
  return (
    <section className="card stack">
      <div>
        <h2>Email</h2>
        <p style={{ overflowWrap: "anywhere" }}>{email}</p>
      </div>
      {me.confirming ? (
        <div className="note">
          <span>
            {me.confirmed ? `Waiting for the code we sent to ${me.confirming}.` : "This email isn’t confirmed yet."}{" "}
            <Link className="link" href="/confirm">
              Enter the code
            </Link>
          </span>
        </div>
      ) : (
        <span className="tag good">Confirmed</span>
      )}
      {open ? (
        <form className="stack" {...f.props}>
          {f.problem && <Problem>{f.problem}</Problem>}
          <Input label="New email" type="email" inputMode="email" placeholder="ada@example.com" autoComplete="email" maxLength={254} {...f.text("email")} />
          {me.confirmed && <PasswordInput label="Your password" placeholder="To check it’s you" autoComplete="current-password" maxLength={128} {...f.text("password")} />}
          <div className="acts pair">
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" look="go" busy={f.busy}>
              Send me a code
            </Button>
          </div>
        </form>
      ) : (
        <Button onClick={() => setOpen(true)}>Change email</Button>
      )}
    </section>
  );
}

function Password() {
  const [open, setOpen] = useState(false);
  return (
    <section className="card stack">
      <h2>Password</h2>
      {open ? <PasswordForm onClose={() => setOpen(false)} /> : <Button onClick={() => setOpen(true)}>Change password</Button>}
    </section>
  );
}

/** Gone when closed, so nobody's password stays behind in it. */
function PasswordForm({ onClose }: { onClose: () => void }) {
  const { toast } = useTalk();
  const f = useForm(changePasswordSchema, { old: "", password: "" }, async (data) => {
    const got = await changePassword(data);
    if (got.ok) {
      toast("Password changed. Other devices were signed out.");
      onClose();
    }
    return got;
  });
  return (
    <form className="stack" {...f.props}>
      {f.problem && <Problem>{f.problem}</Problem>}
      <PasswordInput label="Password now" placeholder="Your password" autoComplete="current-password" maxLength={128} {...f.text("old")} />
      <PasswordInput label="New password" placeholder="At least 10 characters" autoComplete="new-password" maxLength={128} {...f.text("password")} />
      <div className="acts pair">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" look="go" busy={f.busy}>
          Change password
        </Button>
      </div>
    </form>
  );
}

function Devices() {
  const { confirm, toast } = useTalk();
  return (
    <section className="card stack">
      <div>
        <h2>Devices</h2>
        <p className="soft-text">Lost a phone, or used a shared computer?</p>
      </div>
      <div className="acts pair">
        <Button
          onClick={async () => {
            if (!(await confirm({ title: "Sign out everywhere else?", text: "You stay signed in here. Every other device has to sign in again.", yes: "Sign them out" }))) return;
            const got = await signOutOthers().catch(() => null);
            toast(!got ? LOST : !got.ok ? got.error : got.data.others ? `Signed out of ${got.data.others} other ${got.data.others === 1 ? "device" : "devices"}.` : "You weren’t signed in anywhere else.");
          }}
        >
          Sign out everywhere else
        </Button>
        <SignOut />
      </div>
    </section>
  );
}
