import { PLANS, showPosts, showPrice } from "@10rota/shared";
import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { Art } from "@/components/ui";
import { Ring, ShiftPath, Shifts } from "./backdrop";

const STEPS = [
  { icon: "building-store-24", title: "Tell us what you sell", text: "Your business name and one sentence. That’s enough." },
  { icon: "shield-checkmark-48", title: "Approve your first post", text: "It’s waiting when you arrive. Change anything you like." },
  { icon: "person-heart-48", title: "Reply to your buyers", text: "Connect your accounts, and people who want to buy show up." },
];

export const GettingStarted = () => (
  <section className="steps" id="getting-started" aria-labelledby="steps-title">
    <Ring at="ring-steps" />
    <h2 id="steps-title" data-rv>
      Getting started takes three steps
    </h2>
    <ol>
      {STEPS.map((s, i) => (
        <li key={s.title} data-rv>
          <span>
            <Art name={s.icon} size={44} />
            <b aria-hidden="true">{i + 1}</b>
          </span>
          <h3>{s.title}</h3>
          <p>{s.text}</p>
        </li>
      ))}
    </ol>
    <Link className="b go big" href="/start" data-rv>
      Start free
      <ArrowRight />
    </Link>
  </section>
);

const ROWS = [
  ["Ideas", "Think of what to ask for, every day.", "A post is ready for you each day."],
  ["Pictures", "Find one somewhere else.", "It comes with the words."],
  ["Posting", "Open each account and post again.", "Approve once, for all three."],
  ["Buyers", "Read every message to find them.", "Shown first, with a reply."],
] as const;

/* Roles are written out because the phone layout stops browsers from treating this as a table. */
export const Compare = () => (
  <section className="compare" id="compare" aria-labelledby="compare-title">
    <Shifts />
    <div data-rv>
      <h2 id="compare-title">
        AI can write. <span>Someone still has to do the job.</span>
      </h2>
      <p>With an AI chat, the rest of the work is yours. With staff, it isn’t.</p>
    </div>
    <table role="table" data-rv>
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader" scope="col">
            The work
          </th>
          <th role="columnheader" scope="col">
            You and an AI chat
          </th>
          <th role="columnheader" scope="col">
            Your staff
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {ROWS.map(([work, chat, staff]) => (
          <tr role="row" key={work}>
            <th role="rowheader" scope="row">
              {work}
            </th>
            <td role="cell" data-on="You and an AI chat">
              {chat}
            </td>
            <td role="cell" data-on="Your staff">
              <Check aria-hidden="true" />
              {staff}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    <p className="fine">This compares two ways of working. It doesn’t mean other AI tools can’t do these things.</p>
  </section>
);

export const Pricing = ({ freePosts }: { freePosts: number }) => (
  <section className="pricing" id="pricing" aria-labelledby="pricing-title">
    <ShiftPath way="down" />
    <div data-rv>
      <h2 id="pricing-title">Try first. Pay when it helps.</h2>
      <p>You’ll always see the price before you pay for anything.</p>
    </div>
    <ul>
      {PLANS.map((p) => (
        <li key={p.id} className={p.open ? "open" : ""} data-rv>
          <Art name={p.icon} size={44} />
          <h3>{p.name}</h3>
          <p>{p.line}</p>
          <strong className={p.naira === null ? "soon" : ""}>
            {showPrice(p.naira)}
            {!!p.naira && <small> a month</small>}
          </strong>
          <ul>
            {[...(p.id === "free" ? [`${showPosts(freePosts)}, finished for you`] : []), ...p.gives].map((g) => (
              <li key={g}>
                <Check aria-hidden="true" />
                {g}
              </li>
            ))}
          </ul>
          {p.open ? (
            <Link className="b go" href="/start">
              Start free
            </Link>
          ) : (
            <span className="later">{p.id === "sales" ? "Coming later" : "Opening soon"}</span>
          )}
        </li>
      ))}
    </ul>
  </section>
);

const questions = (freePosts: number) => [
  ["Will you post without me?", "No. Nothing goes out until you approve it. If you change the words after that, it comes back to you first."],
  ["Do I need to know about AI?", "No. You read a post and tap Approve, or tell us to try another. If you can send a message, you can use it."],
  ["Is it really free to start?", `Yes. You get ${showPosts(freePosts)} free and we don’t ask for a card.`],
  ["Which accounts does it work with?", "It’s made for Instagram, Facebook and TikTok. X and video come later."],
  ["Do you need my passwords?", "No. You’ll sign in on Instagram, Facebook or TikTok’s own page, so we never see them."],
  ["Will buyers know it’s AI?", "Your staff are AI, and they say so when someone asks."],
  ["Can I stop at any time?", "Yes. Pause your staff in one tap. Nothing new is made or sent until you start them again."],
] as const;

export const Questions = ({ freePosts }: { freePosts: number }) => (
  <section className="questions" id="questions" aria-labelledby="questions-title">
    <Ring at="ring-questions" />
    <h2 id="questions-title" data-rv="l">
      Questions people ask
    </h2>
    <div data-rv="r">
      {questions(freePosts).map(([q, a]) => (
        <details key={q}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </div>
  </section>
);
