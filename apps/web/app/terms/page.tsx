import type { Metadata } from "next";
import Link from "next/link";
import { PlainPage } from "@/components/app/plain-page";

export const metadata: Metadata = { title: "Terms and privacy" };

export default function Terms() {
  return (
    <PlainPage>
      <h1>Terms and privacy</h1>
      <p className="note">This is a draft. A lawyer will check the full wording before 10rota opens to everyone.</p>
      <h2>What we promise</h2>
      <p>Nothing goes out in your name until you approve it.</p>
      <p>Your business’s records are yours. Other businesses can’t see them.</p>
      <p>We keep your name, your email, your picture if you add one, what you tell us about your business, and what you do here. Your password is kept scrambled, so nobody can read it.</p>
      <p>We email you only about your account: codes, password links, and a note when your password or email changes, when a platform signs you out, or when a post doesn’t go. Resend delivers these for us.</p>
      <p>
        Your 10rota staff write with Claude, an AI made by Anthropic. To write a post, we send it what you told us about your business, your facts, your photos, your recent posts and what you ask for. We never send your
        password, your email or your leads’ names and messages. Anthropic keeps what it is sent for up to 30 days, to keep it safe.
      </p>
      <p>
        If you connect Instagram, Facebook or TikTok, you sign in on their own page, so we never see that password. We keep your account’s name and a locked key that lets us post what you approve and see if it went out. We don’t read your
        messages there. Disconnect at any time and we delete the key, the name and the links to what we posted there.
      </p>
      <p>Our team can see how much you use 10rota, which accounts you’ve connected, and why a post didn’t go. The admin pages don’t show your posts, leads or questions.</p>
      <h2>Your data</h2>
      <p>
        You can{" "}
        <Link className="link" href="/delete-my-data">
          delete your data
        </Link>{" "}
        yourself, at any time. If you remove 10rota in your Instagram or Facebook settings and ask there, we delete what came from that account.
      </p>
      <p>You can ask for a copy of your records.</p>
      <p>AI can make mistakes. Read each post before you approve it.</p>
      <p>10rota staff are AI. They say so when someone asks.</p>
      <Link className="link" href="/start">
        Back to sign up
      </Link>
    </PlainPage>
  );
}
