"use client";

import { isOwnPhoto, showDateTime, showWhen } from "@10rota/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Gone } from "@/components/app/gone";
import { Head, PageOf } from "@/components/app/page-of";
import { PostCard, PostNotes } from "@/components/app/post";
import { Art, PostTag } from "@/components/ui";

export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <PageOf>
      {(ws, now) => {
        const post = ws.posts.find((p) => p.id === id);
        if (!post) return <Gone what="post" href="/app/posts" />;
        const connected = Object.values(ws.accounts).includes("on");
        return (
          <>
            <Head title={post.topic} back={{ href: "/app/posts", label: "Posts" }} />
            <div className="cols">
              <PostCard post={post} business={ws.business} staff={ws.social} />
              <div className="stack soft">
                {post.problem && (
                  <div className="note bad">
                    <Art name="wrench-screwdriver-32" size={22} />
                    <span>
                      {post.problem}{" "}
                      <Link className="link" href="/app/staff">
                        Open accounts
                      </Link>
                    </span>
                  </div>
                )}
                {post.status === "approved" && !connected && (
                  <div className="note">
                    <Art name="send-48" size={22} />
                    <span>
                      <Link className="link" href="/app/staff">
                        Connect an account
                      </Link>{" "}
                      and we can send posts like this for you.
                    </span>
                  </div>
                )}
                <section className="card">
                  <dl className="facts">
                    <dt>Status</dt>
                    <dd>
                      <PostTag status={post.status} />
                    </dd>
                    <dt>{["review", "approved"].includes(post.status) ? "Planned for" : "Date"}</dt>
                    <dd>{showWhen(post.goesOut, now)}</dd>
                  </dl>
                </section>
                <PostNotes post={post} staff={ws.social.name} own={isOwnPhoto(ws, post.image)} />
                <section className="card">
                  <h2>History</h2>
                  <ol className="history">
                    {[...post.history].reverse().map((h, i) => (
                      <li key={i}>
                        {h.text}
                        <small>{showDateTime(h.at)}</small>
                      </li>
                    ))}
                  </ol>
                </section>
              </div>
            </div>
          </>
        );
      }}
    </PageOf>
  );
}
