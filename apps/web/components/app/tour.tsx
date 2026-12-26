"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";

const STEPS = [
  { at: "approve", title: "Your first post is ready", text: "Read it, then approve it. Nothing goes out before you do." },
  { at: "posts", title: "All your posts", text: "What’s waiting, what’s planned and what has gone out." },
  { at: "leads", title: "People who want to buy", text: "They land here, each with a reply ready for you." },
  { at: "staff", title: "Your staff", text: "Set their hours, connect your accounts, or pause them." },
  { at: "ask", title: "Stuck? Ask", text: "Type a question and get an answer straight away." },
] as const;
const EDGE = 8;

/** The walkthrough: everything is blurred except the one button being explained. */
export function Tour({ open, onClose }: { open: boolean; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [steps, setSteps] = useState<(typeof STEPS)[number][]>([]);
  const [at, setAt] = useState(0);
  const [spot, setSpot] = useState<DOMRect | null>(null);
  const step = steps[at];

  const target = useCallback((name: string) => document.querySelector(`[data-tour="${name}"]`), []);
  useEffect(() => {
    const dialog = box.current;
    if (!open || !dialog) return;
    let wait = 0;
    const begin = () => {
      // The menu can be there before the page is. Starting early would lose the first and most important step.
      if (!document.querySelector(".page:not(.sk-page)")) {
        wait = requestAnimationFrame(begin);
        return;
      }
      // A step whose button isn't on this page, such as nothing waiting for approval, is left out.
      setSteps(STEPS.filter((s) => target(s.at)));
      setAt(0);
      dialog.showModal();
    };
    begin();
    return () => {
      cancelAnimationFrame(wait);
      dialog.close();
    };
  }, [open, target]);

  useEffect(() => {
    if (!open || !step) return;
    const button = target(step.at);
    button?.scrollIntoView({ block: "center" });
    const measure = () => setSpot(button?.getBoundingClientRect() ?? null);
    measure();
    heading.current?.focus();
    // The page may still be easing in, turning or scrolling under the highlight.
    const moves = ["animationend", "scroll", "resize"] as const;
    moves.forEach((m) => addEventListener(m, measure, true));
    return () => moves.forEach((m) => removeEventListener(m, measure, true));
  }, [open, step, target]);

  const last = at === steps.length - 1;
  return (
    <dialog
      ref={box}
      className="tour"
      aria-labelledby="tour-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {open && step && spot && (
        <>
          {/* Four blurred panels leave a clear window around the button. */}
          <i style={{ inset: `0 0 auto 0`, height: Math.max(0, spot.top - EDGE) }} />
          <i style={{ inset: `${spot.bottom + EDGE}px 0 0 0` }} />
          <i style={{ top: spot.top - EDGE, height: spot.height + EDGE * 2, left: 0, width: Math.max(0, spot.left - EDGE) }} />
          <i style={{ top: spot.top - EDGE, height: spot.height + EDGE * 2, left: spot.right + EDGE, right: 0 }} />
          <b style={{ top: spot.top - EDGE, left: spot.left - EDGE, width: spot.width + EDGE * 2, height: spot.height + EDGE * 2 }} />
          <div className="tour-card" style={place(spot)} key={step.at}>
            <h2 id="tour-title" ref={heading} tabIndex={-1}>
              {step.title}
            </h2>
            <p>{step.text}</p>
            <div className="tour-dots" aria-label={`Step ${at + 1} of ${steps.length}`} role="img">
              {steps.map((s, i) => (
                <span key={s.at} className={i === at ? "on" : ""} />
              ))}
            </div>
            <div className="acts">
              <Button look="bare" onClick={onClose}>
                {last ? "Close" : "Skip"}
              </Button>
              {at > 0 && <Button onClick={() => setAt(at - 1)}>Back</Button>}
              <Button look="go" onClick={() => (last ? onClose() : setAt(at + 1))}>
                {last ? "Start" : "Next"}
              </Button>
            </div>
          </div>
        </>
      )}
    </dialog>
  );
}

/** Beside the button when there is room, otherwise above or below it, and always inside the screen. */
function place(spot: DOMRect): React.CSSProperties {
  const width = Math.min(340, innerWidth - 24);
  const gap = EDGE + 14;
  if (spot.right < 300 && innerWidth > spot.right + gap + width) return { width, left: spot.right + gap, top: Math.min(spot.top - EDGE, innerHeight - 270) };
  const left = Math.min(Math.max(12, spot.left - EDGE), innerWidth - width - 12);
  return spot.top > innerHeight / 2 ? { width, left, bottom: innerHeight - spot.top + gap } : { width, left, top: spot.bottom + gap };
}
