"use client";

import { Bell, Check, House, Image as Picture, MessageCircle, Pause, Play, Send, Users } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { LogoTiny } from "@/components/logo";
import { Art, Brand, Button } from "@/components/ui";

/* The moving picture at the top: one post being made, approved by the owner and published, then a buyer arriving.
   It plays while it is on screen, and one button stops all of it. */

const STEPS = [
  { note: "Writing today’s post", done: 28, waiting: 0, buyers: 3, ms: 3000 },
  { note: "Waiting for you", done: 55, waiting: 1, buyers: 3, ms: 2600 },
  { note: "You approved it. Publishing", done: 82, waiting: 0, buyers: 3, ms: 2800 },
  { note: "Someone wants to buy", done: 100, waiting: 0, buyers: 4, ms: 3800 },
] as const;
const PATH = [
  { icon: "edit-32", text: "Written" },
  { icon: "shield-checkmark-48", text: "You approve" },
  { icon: "send-48", text: "Published" },
  { icon: "person-heart-48", text: "A buyer replies" },
];

export function Stage() {
  const [at, setAt] = useState(1);
  const [playing, setPlaying] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const stopped = useRef(false);

  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const seen = new IntersectionObserver(([e]) => setPlaying(!!e?.isIntersecting && !still && !stopped.current), {
      threshold: 0.2,
    });
    if (box.current) seen.observe(box.current);
    return () => seen.disconnect();
  }, []);
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setAt((n) => (n + 1) % STEPS.length), STEPS[at]!.ms);
    return () => clearTimeout(t);
  }, [playing, at]);

  const step = STEPS[at]!;
  return (
    <div className="stage" ref={box} data-step={at} data-playing={playing}>
      <div
        className="scene"
        role="img"
        aria-label="Tenrota at work: a post about two armchairs is written, approved by the owner and published, then a buyer replies"
      >
        <span className="tile t-spark">
          <Art name="bot-sparkle-24" size={38} />
        </span>
        <svg className="dash" viewBox="0 0 84 66">
          <path d="M0 4h52q14 0 14 14v8q0 10-6 16t0 24" />
        </svg>
        <div className="win">
          <div className="rail">
            <LogoTiny className="logo-mark" />
            <House />
            <Picture />
            <Users />
            <MessageCircle />
          </div>
          <div className="in">
            <div className="hey">
              <div>
                <strong>Hello, Ada</strong>
                <span>Here’s what your staff did today.</span>
              </div>
              <Bell />
            </div>
            <div className="nums">
              <div>
                Posts made<b>12</b>
              </div>
              <div>
                Waiting for you
                <b key={`w${step.waiting}`} className="flip">
                  {step.waiting}
                </b>
              </div>
              <div>
                Buyers found
                <b key={`b${step.buyers}`} className="flip">
                  {step.buyers}
                </b>
              </div>
            </div>
            <div className="pair">
              <div className="mini">
                <Image src="/photos/furniture-1.jpg" alt="" width={520} height={300} priority sizes="(max-width: 699px) 80vw, 320px" />
                <p className="typed">One bold chair can change a whole room.</p>
                <p className="typed two">Which would you take home?</p>
                <span className="ok">
                  <Check />
                  {at >= 2 ? "Approved" : "Approve"}
                </span>
              </div>
              <ol className="path">
                {PATH.map((p, i) => (
                  <li key={p.text} className={i === at ? "now" : ""}>
                    <Art name={p.icon} size={24} />
                    {p.text}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
        {(["instagram", "facebook", "tiktok"] as const).map((p) => (
          <span key={p} className={`tile t-${p}`}>
            <Brand name={p} size={32} />
            <i>
              <Check />
            </i>
          </span>
        ))}
        <div className="job">
          <Art name="megaphone-loud-32" size={34} />
          <span>
            <b>Social media manager</b>
            <small>{step.note}</small>
          </span>
          <i style={{ "--done": step.done / 100 } as React.CSSProperties} />
        </div>
        <div className="buyer">
          <span className="face">
            N<Brand name="instagram" size={22} />
          </span>
          <span>
            <b>Ngozi</b>
            <small>I love the orange chair. Do you deliver?</small>
          </span>
          <em>
            <Send />
            Reply ready
          </em>
        </div>
      </div>
      <Button
        className="hold"
        onClick={() => {
          stopped.current = playing;
          setPlaying(!playing);
        }}
      >
        {playing ? <Pause /> : <Play />}
        {playing ? "Pause" : "Watch it work"}
      </Button>
    </div>
  );
}
