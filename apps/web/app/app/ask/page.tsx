"use client";

import { Chat } from "@/components/app/chat";
import { Head, PageOf } from "@/components/app/page-of";

export default function Ask() {
  return (
    <PageOf>
      {(ws) => (
        <>
          <Head title={`Ask ${ws.social.name}`} />
          <div className="card">
            <Chat ws={ws} />
          </div>
        </>
      )}
    </PageOf>
  );
}
