"use client";

import { TIME_ZONE, freePostsLeft, isOwnPhoto, nextToReview, setupLeft, showTimeLeft, showWhen } from "@10rota/shared";
import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { PageOf } from "@/components/app/page-of";
import { PostCard, PostNotes } from "@/components/app/post";
import { SalesManager } from "@/components/app/sales";
import { Staffer } from "@/components/app/staffer";
import { Art, Brand, Shot } from "@/components/ui";
import { useHere } from "@/lib/workspace";

const SETUP_AT: Record<string, string> = { about: "/app/business", hours: "/app/staff", accounts: "/app/staff" };

const hello = (now: Date) => {
  const h = Number(now.toLocaleString("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: TIME_ZONE }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

export default function Home() {
  const { me, making } = useHere();
  return (
    <PageOf>
      {(ws, now) => {
        const post = nextToReview(ws);
        const waiting = ws.posts.filter((p) => p.status === "review").length;
        const fresh = ws.leads.filter((l) => l.status === "new").sort((a, b) => a.replyBy.localeCompare(b.replyBy));
        const lead = fresh[0];
        const setup = setupLeft(ws);
        const coming = ws.posts
          .filter((p) => p.id !== post?.id && (p.status === "review" || p.status === "approved"))
          .sort((a, b) => a.goesOut.localeCompare(b.goesOut))
          .slice(0, 3);
        const failed = ws.posts.find((p) => p.status === "failed");
        return (
          <>
            <div className="welcome">
              <Staffer look={ws.social.look} size={84} resting={ws.social.paused} />
              <div>
                <h1>
                  {hello(now)}
                  {me.name && `, ${me.name.split(" ")[0]}`}
                </h1>
                <p className="soft-text">
                  {ws.social.paused ? `${ws.social.name} is taking a break.` : post ? `${ws.social.name} has ${waiting === 1 ? "a post" : `${waiting} posts`} ready for you to check.` : "You’re all caught up."}
                </p>
              </div>
            </div>
            {ws.social.paused && (
              <p className="note">
                <Art name="clock-alarm-48" size={22} />
                <span>
                  {ws.social.name} is paused, so nothing new is made.{" "}
                  <Link className="link" href="/app/staff">
                    Start again
                  </Link>
                </span>
              </p>
            )}
            {failed && (
              <p className="note bad">
                <Art name="wrench-screwdriver-32" size={22} />
                <span>
                  A post didn’t go out.{" "}
                  <Link className="link" href={`/app/posts/${failed.id}`}>
                    See why
                  </Link>
                </span>
              </p>
            )}
            <div className="figures four">
              <Link className="card" href="/app/posts">
                <Art name="image-48" size={36} />
                <span>
                  To check<b>{waiting}</b>
                </span>
              </Link>
              <Link className="card" href="/app/leads">
                <Art name="person-heart-48" size={36} />
                <span>
                  New leads<b>{fresh.length}</b>
                </span>
              </Link>
              <Link className="card" href="/app/business">
                <Art name="star-48" size={36} />
                <span>
                  Free left
                  <b>
                    {freePostsLeft(ws)}
                    <small> of {ws.freePosts}</small>
                  </b>
                </span>
              </Link>
              <Link className="card" href="/app/posts">
                <Art name="calendar-48" size={36} />
                <span>
                  Coming up<b>{ws.posts.filter((p) => p.status === "approved").length}</b>
                </span>
              </Link>
            </div>
            <div className="cols home reorder">
              <div className="stack">
              {post ? (
                <section>
                  <div className="over">
                    <h2>Next post: {post.topic}</h2>
                    <span className="soft-text small">Planned for {showWhen(post.goesOut, now)}</span>
                  </div>
                  <PostCard key={post.id} post={post} business={ws.business} staff={ws.social} />
                </section>
              ) : (
                <section className="card empty">
                  <Art name="checkmark-circle-48" size={52} />
                  <h2>{making ? `${ws.social.name} is writing your next post` : "Nothing to check"}</h2>
                  <p>{making ? "It will be here in a moment." : "Your next post will appear here when it’s ready."}</p>
                  <Link className="b" href="/app/posts">
                    See your posts
                  </Link>
                </section>
              )}
              <div className="late">
                {coming.length > 0 && (
                  <section className="card">
                    <h2>After that</h2>
                    <ul className="coming">
                      {coming.map((p) => (
                        <li key={p.id}>
                          <Link href={`/app/posts/${p.id}`}>
                            <Shot className="thumb" src={p.image} alt="" width={112} height={112} />
                            <span>
                              <b>{p.topic}</b>
                              <small>{showWhen(p.goesOut, now)}</small>
                            </span>
                            {p.status === "approved" && <Art name="checkmark-circle-48" size={24} />}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
              </div>
              <div className="stack soft">
                {post && <PostNotes post={post} staff={ws.social.name} own={isOwnPhoto(ws, post.image)} />}
                {setup.some((s) => !s.done) && (
                  <section className="card">
                    <h2>Finish setting up</h2>
                    <p className="soft-text small">Do these whenever you like.</p>
                    <ul className="todo">
                      {setup.map((s) => (
                        <li key={s.id}>
                          <Link href={SETUP_AT[s.id] ?? "/app"} className={s.done ? "done" : ""}>
                            <i>{s.done && <Check />}</i>
                            {s.label}
                            {s.done ? <span className="vh"> (done)</span> : <ArrowRight />}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {lead ? (
                  <section className="card lead-peek">
                    <h2>Someone wants to buy</h2>
                    <div className="who">
                      <span className="face">
                        {lead.name[0]}
                        <Brand name={lead.platform} size={22} />
                      </span>
                      <span>
                        <b>{lead.name}</b>
                        <small>{showTimeLeft(lead.replyBy, now)}</small>
                      </span>
                    </div>
                    <p className="quote">{lead.talk.at(-1)?.text}</p>
                    <Link className="b go" href={`/app/leads/${lead.id}`}>
                      See the reply
                    </Link>
                  </section>
                ) : (
                  <section className="card empty">
                    <Art name="person-heart-48" size={44} />
                    <h2>No new leads</h2>
                    <p>People who want to buy will show here.</p>
                  </section>
                )}
                <SalesManager ws={ws} />
              </div>
            </div>
          </>
        );
      }}
    </PageOf>
  );
}
