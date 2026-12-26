import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/ui";
import "@/styles/app.css";

export const metadata: Metadata = { title: "Terms and privacy" };

export default function Terms() {
  return (
    <main className="gate-form solo soft">
      <Link href="/" aria-label="10rota home">
        <Logo />
      </Link>
      <h1>Terms and privacy</h1>
      <p className="note">This is a draft. A lawyer will check the full wording before 10rota opens to everyone.</p>
      <h2>What we promise</h2>
      <p>Nothing goes out in your name until you approve it.</p>
      <p>Your business’s records are yours. Other businesses can’t see them.</p>
      <p>We keep your name, your email, your picture if you add one, what you tell us about your business, and what you do here. Your password is kept scrambled, so nobody can read it.</p>
      <p>We email you only about your account: codes, password links, and a note when your password or email changes. Resend delivers these for us.</p>
      <p>
        Your 10rota staff write with Claude, an AI made by Anthropic. To write a post, we send it what you told us about your business, your facts, your photos, your recent posts and what you ask for. We never send your
        password, your email or your leads’ names and messages. Anthropic keeps what it is sent for up to 30 days, to keep it safe.
      </p>
      <p>Our team can see how much you use 10rota. The admin pages don’t show your posts, leads or questions.</p>
      <p>You can ask for a copy of your records, or ask us to delete them.</p>
      <p>AI can make mistakes. Read each post before you approve it.</p>
      <p>10rota staff are AI. They say so when someone asks.</p>
      <Link className="link" href="/start">
        Back to sign up
      </Link>
    </main>
  );
}
