import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/ui";
import "@/styles/app.css";

export const metadata: Metadata = { title: "Terms and privacy" };

export default function Terms() {
  return (
    <main className="gate-form solo soft">
      <Link href="/" aria-label="Tenrota home">
        <Logo />
      </Link>
      <h1>Terms and privacy</h1>
      <p className="note">This is a draft. A lawyer will check the full wording before anyone can sign up.</p>
      <h2>What we promise</h2>
      <p>Nothing goes out in your name until you approve it.</p>
      <p>Your business’s records are yours. Other businesses can’t see them.</p>
      <p>You can ask for a copy of your records, or ask us to delete them.</p>
      <p>Tenrota staff are AI. They say so when someone asks.</p>
      <Link className="link" href="/start">
        Back to sign up
      </Link>
    </main>
  );
}
