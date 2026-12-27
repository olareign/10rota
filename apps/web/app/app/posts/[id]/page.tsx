"use client";

import { connected, isOwnPhoto, showWhen } from "@10rota/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Connected } from "@/components/app/accounts";
import { NeedsYou, WhereItIs } from "@/components/app/going";
import { Gone } from "@/components/app/gone";
import { Head, PageOf } from "@/components/app/page-of";
import { PostCard, PostNotes } from "@/components/app/post";
import { PostTag } from "@/components/ui";

export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <PageOf>
      {(ws, now) => {
        const post = ws.posts.find((p) => p.id === id);
        if (!post) return <Gone what="post" href="/app/posts" />;
        return (
          <>
            <Head title={post.topic} back={{ href: "/app/posts", label: "Posts" }} />
            <Connected />
            <NeedsYou post={post} />
            <div className="cols">
              <PostCard post={post} business={ws.business} staff={ws.social} />
              <div className="stack soft">
                <WhereItIs post={post} />
                {post.status === "approved" && !connected(ws).length && ws.open.length > 0 && (
                  <div className="note">
                    <span>
                      <Link className="link" href="/app/staff#accounts">
                        Connect an account
                      </Link>{" "}
                      and {ws.social.name} can post this for you.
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
                        <small>{showWhen(h.at, now)}</small>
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
