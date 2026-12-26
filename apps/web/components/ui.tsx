"use client";

import type { LeadStatus, Platform, PostStatus } from "@tenrota/shared";
import { PLATFORM_NAME } from "@tenrota/shared";
import { Eye, EyeOff, Moon, Sun } from "lucide-react";
import Image from "next/image";
import {
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";

export function Button({ look, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: "go" | "bare" | "icon" }) {
  return <button type="button" {...rest} className={`b ${look ?? ""} ${className}`} />;
}

/** Full-colour picture icons, for things. Line icons (lucide) are for buttons and menus. */
export const Art = ({ name, size = 28 }: { name: string; size?: number }) => (
  <Image src={`/icons/${name}.svg`} alt="" width={size} height={size} unoptimized />
);
export const Brand = ({ name, size = 18 }: { name: Platform; size?: number }) => (
  <Image src={`/brands/${name}.svg`} alt={PLATFORM_NAME[name]} width={size} height={size} unoptimized />
);
export const Logo = () => (
  <span className="logo">
    <svg viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="8" fill="var(--p)" />
      <path d="M7 9h14M14 9v11" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
    Tenrota
  </span>
);

const POST_TAG: Record<PostStatus, [string, string]> = {
  review: ["For you to check", "say"],
  approved: ["Approved", "good"],
  sent: ["Sent", "warn"],
  published: ["Published", "good"],
  failed: ["Not sent", "bad"],
  skipped: ["Skipped", ""],
};
export const LEAD_LABEL: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  won: "Won",
  lost: "Lost",
  not_a_lead: "Not a lead",
};
const LEAD_TONE: Record<LeadStatus, string> = { new: "say", contacted: "warn", won: "good", lost: "", not_a_lead: "" };
export const postLabel = (s: PostStatus) => POST_TAG[s][0];
export const PostTag = ({ status }: { status: PostStatus }) => <span className={`tag ${POST_TAG[status][1]}`}>{POST_TAG[status][0]}</span>;
export const LeadTag = ({ status }: { status: LeadStatus }) => <span className={`tag ${LEAD_TONE[status]}`}>{LEAD_LABEL[status]}</span>;

type FieldBase = { label: string; error?: string | undefined; hint?: string; placeholder: string };
const about = (id: string, error?: string, hint?: string) => (error ? `${id}-e` : hint ? `${id}-h` : undefined);
const Under = ({ id, error, hint }: { id: string; error?: string | undefined; hint?: string | undefined }) =>
  error ? (
    <p className="err" id={`${id}-e`}>
      {error}
    </p>
  ) : hint ? (
    <p className="small soft-text" id={`${id}-h`}>
      {hint}
    </p>
  ) : null;

export function Input({ label, error, hint, ...rest }: FieldBase & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={!!error} aria-describedby={about(id, error, hint)} {...rest} />
      <Under id={id} error={error} hint={hint} />
    </div>
  );
}

export function TextArea({ label, error, hint, ...rest }: FieldBase & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} aria-invalid={!!error} aria-describedby={about(id, error, hint)} {...rest} />
      <Under id={id} error={error} hint={hint} />
    </div>
  );
}

export function PasswordInput({ label, error, hint, ...rest }: FieldBase & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const [seen, setSeen] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="pass">
        <input id={id} aria-invalid={!!error} aria-describedby={about(id, error, hint)} {...rest} type={seen ? "text" : "password"} />
        <button type="button" onClick={() => setSeen(!seen)} aria-label={seen ? "Hide password" : "Show password"}>
          {seen ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </div>
      <Under id={id} error={error} hint={hint} />
    </div>
  );
}

/** One choice or several, as tappable chips built on real radio and checkbox inputs. */
export function Picks<T extends string | number>({
  label,
  options,
  value,
  onChange,
  many,
  error,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: readonly T[];
  onChange: (next: T[]) => void;
  many?: boolean;
  error?: string | undefined;
}) {
  const id = useId();
  return (
    <fieldset className="field" aria-describedby={error ? `${id}-e` : undefined}>
      <legend>{label}</legend>
      <div className="picks" style={{ marginTop: 6 }}>
        {options.map((o) => (
          <label key={o.value}>
            <input
              type={many ? "checkbox" : "radio"}
              name={id}
              checked={value.includes(o.value)}
              onChange={() => onChange(!many ? [o.value] : value.includes(o.value) ? value.filter((v) => v !== o.value) : [...value, o.value])}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      <Under id={id} error={error} />
    </fieldset>
  );
}

/* ── One confirm box and one toast for the whole app ─────────────────────────────────────────────────────────────── */
type Ask = { title: string; text: string; yes: string };
type Note = { id: number; text: string; undo?: (() => void) | undefined };
const Talk = createContext<{ confirm: (a: Ask) => Promise<boolean>; toast: (text: string, undo?: () => void) => void } | null>(null);

export function useTalk() {
  const talk = useContext(Talk);
  if (!talk) throw new Error("useTalk needs <TalkProvider>");
  return talk;
}

export function TalkProvider({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  const settle = useRef<(yes: boolean) => void>(() => {});
  const count = useRef(0);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);

  const confirm = useCallback((a: Ask) => {
    settle.current(false);
    setAsk(a);
    box.current?.showModal();
    return new Promise<boolean>((done) => (settle.current = done));
  }, []);
  const drop = useCallback((id: number) => setNotes((all) => all.filter((n) => n.id !== id)), []);
  const toast = useCallback(
    (text: string, undo?: () => void) => {
      if (!text) return;
      const id = ++count.current;
      setNotes([{ id, text, undo }]);
      setTimeout(() => drop(id), undo ? 8000 : 5000);
    },
    [drop],
  );
  const value = useMemo(() => ({ confirm, toast }), [confirm, toast]);

  return (
    <Talk value={value}>
      {children}
      <dialog
        ref={box}
        className="box"
        aria-labelledby="ask-title"
        onClose={(e) => {
          settle.current(e.currentTarget.returnValue === "yes");
          e.currentTarget.returnValue = "";
        }}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      >
        <h2 id="ask-title">{ask?.title}</h2>
        <p className="soft-text">{ask?.text}</p>
        <form method="dialog" className="acts pair">
          <button className="b" value="" autoFocus>
            Cancel
          </button>
          <button className="b go" value="yes">
            {ask?.yes}
          </button>
        </form>
      </dialog>
      <div className="toasts" role="status">
        {notes.map((n) => (
          <div key={n.id} className="toast">
            <span>{n.text}</span>
            <button
              type="button"
              onClick={() => {
                n.undo?.();
                drop(n.id);
              }}
            >
              {n.undo ? "Undo" : "Close"}
            </button>
          </div>
        ))}
      </div>
    </Talk>
  );
}

export function ThemeButton() {
  return (
    <Button
      look="icon"
      aria-label="Switch between light and dark"
      onClick={() => {
        const root = document.documentElement;
        const next = root.dataset.theme === "dark" ? "light" : "dark";
        root.dataset.theme = next;
        try {
          localStorage.setItem("tenrota.theme", next);
        } catch {
          // Private windows can refuse storage; the choice then lasts for this page only.
        }
      }}
    >
      <Sun className="sun" />
      <Moon className="moon" />
    </Button>
  );
}
