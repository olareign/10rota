import Link from "next/link";
import { PLATFORMS, PLATFORM_NAME, showPosts } from "@10rota/shared";
import { SampleButton } from "@/components/app/sample";
import { LogoName } from "@/components/logo";
import { Art, Brand, Logo } from "@/components/ui";

const promises = (freePosts: number) => [
  { icon: "star-48", title: `${showPosts(freePosts)} free`, text: "Try it before you pay. No card." },
  { icon: "shield-checkmark-48", title: "You approve first", text: "Nothing goes out until you approve it." },
  { icon: "clock-alarm-48", title: "Your hours", text: "You choose the days and times your staff work." },
  { icon: "bot-sparkle-24", title: "They say they’re AI", text: "Your staff tell anyone who asks." },
];

export const SiteFooter = ({ freePosts }: { freePosts: number }) => (
  <footer>
    <div className="foot">
      <ul className="promises" aria-label="What you can count on">
        {promises(freePosts).map((p) => (
          <li key={p.title} data-rv>
            <Art name={p.icon} size={36} />
            <b>{p.title}</b>
            {p.text}
          </li>
        ))}
      </ul>
      <div className="foot-grid">
        <div>
          <Logo />
          <p>AI staff that make your posts and find people who want to buy, while you stay the boss.</p>
        </div>
        <nav aria-label="Explore">
          <h2>Explore</h2>
          <ul>
            <li>
              <a href="#staff">Your staff</a>
            </li>
            <li>
              <a href="#getting-started">Getting started</a>
            </li>
            <li>
              <a href="#pricing">Pricing</a>
            </li>
            <li>
              <a href="#questions">Questions</a>
            </li>
          </ul>
        </nav>
        <nav aria-label="Your account">
          <h2>Your account</h2>
          <ul>
            <li>
              <Link href="/start">Start free</Link>
            </li>
            <li>
              <SampleButton plain />
            </li>
            <li>
              <Link href="/sign-in">Sign in</Link>
            </li>
          </ul>
        </nav>
        <div>
          <h2>Made for</h2>
          <ul>
            {PLATFORMS.map((p) => (
              <li key={p}>
                <span>
                  <Brand name={p} size={24} />
                  {PLATFORM_NAME[p]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="small-print">
        <p>© {new Date().getFullYear()} 10rota. Names, numbers and messages on this page are examples.</p>
        <span>
          <Link href="/terms">Terms and privacy</Link>
          <Link href="/delete-my-data">Delete your data</Link>
        </span>
      </div>
    </div>
    <div className="fade-name">
      <LogoName />
    </div>
  </footer>
);
