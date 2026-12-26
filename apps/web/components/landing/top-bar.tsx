import Link from "next/link";
import { Logo, ThemeButton } from "@/components/ui";

export const TopBar = () => (
  <header className="top">
    <Link href="/" aria-label="10rota home">
      <Logo />
    </Link>
    <nav aria-label="Main">
      <a href="#staff">Your staff</a>
      <a href="#getting-started">Getting started</a>
      <a href="#pricing">Pricing</a>
      <a href="#questions">Questions</a>
    </nav>
    <div>
      <ThemeButton />
      <Link className="b enter" href="/sign-in">
        Sign in
      </Link>
      <Link className="b go" href="/start">
        Get started
      </Link>
    </div>
  </header>
);
