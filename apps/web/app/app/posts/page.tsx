"use client";

import { POST_STATUSES, showWhen, type Post } from "@tenrota/shared";
import { ChevronRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { List } from "@/components/app/list";
import { Head, PageOf } from "@/components/app/page-of";
import { Art, PostTag, postLabel } from "@/components/ui";

const FILTERS = POST_STATUSES.map((s) => ({ label: postLabel(s), keep: (p: Post) => p.status === s }));
const SORTS = [
  { label: "Newest first", by: (a: Post, b: Post) => b.goesOut.localeCompare(a.goesOut) },
  { label: "Oldest first", by: (a: Post, b: Post) => a.goesOut.localeCompare(b.goesOut) },
  { label: "By name", by: (a: Post, b: Post) => a.topic.localeCompare(b.topic) },
];

export default function Posts() {
  return (
    <PageOf loader="list">
      {(ws, now) => (
        <>
          <Head title="Posts" />
          <List
            what="posts"
            items={ws.posts}
            words={(p) => `${p.topic} ${p.caption}`}
            filters={FILTERS}
            sorts={SORTS}
            row={(p) => (
              <Link className="row" href={`/app/posts/${p.id}`}>
                <Image className="thumb" src={p.image} alt="" width={112} height={112} />
                <span>
                  <b>{p.topic}</b>
                  <small>{showWhen(p.goesOut, now)}</small>
                </span>
                <PostTag status={p.status} />
                <ChevronRight />
              </Link>
            )}
            empty={
              <div className="empty">
                <Art name="image-48" size={52} />
                <h2>No posts yet</h2>
                <p>Your social media manager’s posts will appear here.</p>
              </div>
            }
          />
        </>
      )}
    </PageOf>
  );
}
