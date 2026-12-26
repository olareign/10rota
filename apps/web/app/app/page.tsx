"use client";

import { FREE_POSTS, freePostsLeft, nextToReview, setupLeft, showTimeLeft, showWhen } from "@tenrota/shared";
import { ArrowRight, Check } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Head, PageOf } from "@/components/app/page-of";
import { PostCard } from "@/components/app/post";
import { Art, Brand } from "@/components/ui";

const SETUP_AT: Record<string, string> = { sells: "/app/business", hours: "/app/staff", accounts: "/app/staff" };

export default function Home() {
  return (
    <PageOf loader="home">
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
            <Head title={post ? "Your next post is ready" : "You’re all caught up"} text={ws.business.name} />
            {ws.social.paused && (
              <p className="note">
                <Art name="clock-alarm-48" size={22} />
                <span>
                  Your social media manager is paused.{" "}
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
            <div className="figures">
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
                    <small> of {FREE_POSTS}</small>
                  </b>
                </span>
              </Link>
            </div>
            <div className="cols">
              {post ? (
                <section>
                  <div className="over">
                    <h2>{post.topic}</h2>
                    <span className="soft-text small">Planned for {showWhen(post.goesOut, now)}</span>
                  </div>
                  <PostCard key={post.id} post={post} business={ws.business} />
                </section>
              ) : (
                <section className="card empty">
                  <Art name="checkmark-circle-48" size={52} />
                  <h2>Nothing to check</h2>
                  <p>Your next post will appear here when it’s ready.</p>
                  <Link className="b" href="/app/posts">
                    See your posts
                  </Link>
                </section>
              )}
              <div className="stack soft">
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
                {coming.length > 0 && (
                  <section className="card">
                    <h2>Coming up</h2>
                    <ul className="coming">
                      {coming.map((p) => (
                        <li key={p.id}>
                          <Link href={`/app/posts/${p.id}`}>
                            <Image className="thumb" src={p.image} alt="" width={112} height={112} />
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
          </>
        );
      }}
    </PageOf>
  );
}
