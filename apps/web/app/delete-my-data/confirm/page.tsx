import type { Metadata } from "next";
import { ConfirmDeletion } from "@/components/app/deletion";
import { PlainPage } from "@/components/app/plain-page";

export const metadata: Metadata = { title: "Delete everything?", robots: { index: false }, referrer: "no-referrer" };

export default function Confirm() {
  return (
    <PlainPage>
      <div className="stack">
        <h1>Delete everything?</h1>
        <p>Your account, business, posts, leads, chats and photos go for good. Accounts you connected are disconnected, and approved posts that haven’t gone out won’t.</p>
        <p className="soft-text">We can’t bring any of it back.</p>
      </div>
      <ConfirmDeletion />
    </PlainPage>
  );
}
