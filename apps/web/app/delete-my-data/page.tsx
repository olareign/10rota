import type { Metadata } from "next";
import Link from "next/link";
import { AskDeletion } from "@/components/app/deletion";
import { PlainPage } from "@/components/app/plain-page";

export const metadata: Metadata = { title: "Delete your data" };

export default function DeleteMyData() {
  return (
    <PlainPage>
      <div className="stack">
        <h1>Delete your data</h1>
        <p className="soft-text">Tell us your email and we’ll send you a link. Open it, say yes, and we delete everything straight away.</p>
      </div>
      <AskDeletion />
      <h2>What we delete</h2>
      <ul className="dots">
        <li>Your account: name, email, password and picture.</li>
        <li>Your business: what you told us, posts, leads, chats and photos.</li>
        <li>The name and key of every account you connected.</li>
      </ul>
      <h2>What stays</h2>
      <ul className="dots">
        <li>Posts already on Instagram, Facebook or TikTok. Delete those there.</li>
        <li>A note that we did it, and what your staff’s writing cost us. Neither says who you are.</li>
        <li>Backup copies, for a short time, until newer ones replace them.</li>
        <li>What we sent to Anthropic for writing, for up to 30 days.</li>
      </ul>
      <h2>Only want to remove one account?</h2>
      <p>Sign in, open Staff and tap Disconnect. We delete its name and key, and the links to what we posted there. The rest of your business stays.</p>
      <p>You can also remove 10rota in your Instagram or Facebook settings and ask for your data to be deleted. They tell us, and give you a code and a page to see that it’s done.</p>
      <Link className="link" href="/terms">
        Terms and privacy
      </Link>
    </PlainPage>
  );
}
