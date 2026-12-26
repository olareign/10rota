import Link from "next/link";
import { Logo, ThemeButton } from "@/components/ui";

export const TopBar = () => (
  <header className="top">
    <Link href="/" aria-label="Tenrota home">
      <Logo />
    </Link>
    <nav aria-label="Main">
      <a href="#staff">Your staff</a>
      <a href="#posts">Posts</a>
      <a href="#leads">Leads</a>
    </nav>
    <div>
      <ThemeButton />
      <Link className="b go" href="/start">
        Get started
      </Link>
    </div>
  </header>
);
