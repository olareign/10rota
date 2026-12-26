"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

export type Found = { href: string; label: string; small: string };

/** Finds anything by name from any page. "/" jumps to it, the arrow keys move through what it found. */
export function Finder({ label, look, all }: { label: string; look: (text: string) => Found[]; all?: (text: string) => string }) {
  const router = useRouter();
  const id = useId();
  const box = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const words = text.trim();
  const found = words ? look(words).slice(0, 7) : [];
  const shown = open && !!words;

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if (e.key !== "/" || typing || e.metaKey || e.ctrlKey || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      box.current?.focus();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const go = () => {
    const href = found[at]?.href ?? (words && all?.(words));
    if (href) router.push(href);
  };
  return (
    <div className="finder" role="search" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <Search aria-hidden />
      <input
        ref={box}
        type="search"
        role="combobox"
        aria-label={label}
        aria-expanded={shown}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={shown && found[at] ? `${id}-${at}` : undefined}
        placeholder={label}
        maxLength={100}
        autoComplete="off"
        value={text}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setText(e.target.value);
          setAt(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          else if (e.key === "Enter") go();
          else if (found.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            setAt((at + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length);
          }
        }}
      />
      <kbd aria-hidden>/</kbd>
      {shown && (
        <div className="found" id={id} role="listbox" aria-label="What we found">
          {found.map((f, i) => (
            <Link key={f.href} id={`${id}-${i}`} href={f.href} role="option" aria-selected={i === at} tabIndex={-1}>
              <b>{f.label}</b>
              <small>{f.small}</small>
            </Link>
          ))}
          {!found.length && <p>{all ? "Press Enter to search." : "Nothing matches."}</p>}
        </div>
      )}
    </div>
  );
}
