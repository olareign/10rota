"use client";

import { ASKS, PLATFORM_NAME, platformSchema, type Finished, type Platform, type Workspace } from "@10rota/shared";
import { Check, X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Gone } from "@/components/app/gone";
import { Head, PageOf } from "@/components/app/page-of";
import { Lines } from "@/components/app/post";
import { Brand, Button, useTalk } from "@/components/ui";
import { ask } from "@/lib/ask";
import type { Answer } from "@/lib/server";

const NO: Record<string, (name: string) => string> = {
  cancelled: () => "You didn’t finish signing in, so nothing was connected.",
  late: () => "That sign-in ran out. Start again.",
  boxes: (name) => `Something was left out. Leave every box ticked on ${name}’s page.`,
  page: () => "We couldn’t find a Page. Choose your Page on Facebook’s screen, and leave every box ticked.",
  again: (name) => `${name} didn’t finish connecting. Try again.`,
};

export default function Connect() {
  const found = platformSchema.safeParse(useParams<{ platform: string }>().platform);
  const choose = useSearchParams().get("choose");
  if (!found.success) return <Gone what="page" href="/app/staff" />;
  return <PageOf>{(ws) => (choose && found.data === "facebook" ? <Choose state={choose} /> : <Before ws={ws} platform={found.data} />)}</PageOf>;
}

/** Goes back to the post they came from, or to their accounts. */
const landing = (platform: Platform, post: string | null) => (post ? `/app/posts/${post}?connected=${platform}` : `/app/staff?connected=${platform}`);

/** What we may and may not do, before they leave for the platform's own page. */
function Before({ ws, platform }: { ws: Workspace; platform: Platform }) {
  const router = useRouter();
  const q = useSearchParams();
  const { toast } = useTalk();
  const name = PLATFORM_NAME[platform];
  const { can, cannot, needs } = ASKS[platform];
  const problem = NO[q.get("no") ?? ""];
  const from = q.get("post");
  const post = ws.posts.some((p) => p.id === from) ? from : null;
  const back = post ? { href: `/app/posts/${post}`, label: "Back to the post" } : { href: "/app/staff", label: "Staff" };
  const go = async () => {
    const got = await ask<{ url: string } | Finished>(`/me/accounts/${platform}/connect`, post ? { post } : {});
    if (!got.ok) return toast(got.error);
    // Leaving the page takes a moment. The button stays busy until it happens.
    if ("url" in got.data) return location.assign(got.data.url), new Promise(() => {});
    router.push(landing(platform, post));
    router.refresh();
  };
  return (
    <>
      <Head title={`Connect ${name}`} back={back} />
      <div className="connect">
        {problem && (
          <p className="note bad" role="alert">
            <span>{problem(name)}</span>
          </p>
        )}
        {ws.open.includes(platform) ? (
          <>
            <section className="card stack">
              <Brand name={platform} size={44} />
              <h2>What {ws.social.name} can do</h2>
              <ul className="can">
                {can.map((t) => (
                  <li key={t}>
                    <Check className="tick" />
                    {t}
                  </li>
                ))}
              </ul>
              <h2>What {ws.social.name} can’t do</h2>
              <ul className="can">
                {cannot.map((t) => (
                  <li key={t}>
                    <X />
                    {t}
                  </li>
                ))}
              </ul>
            </section>
            <p className="note">
              <span>
                <b>{needs.title}.</b> {needs.text}
              </span>
            </p>
            <div className="acts pair">
              <Button look="go" onClick={go}>
                Continue to {name}
              </Button>
              <Link className="b" href={back.href}>
                Not now
              </Link>
            </div>
            <p className="soft-text small">You sign in on their own page. We never see your password.</p>
          </>
        ) : (
          <section className="card empty">
            <h2>{name} opens soon</h2>
            <p>You can still share each post there yourself.</p>
            <Link className="b" href={back.href}>
              Go back
            </Link>
          </section>
        )}
      </div>
    </>
  );
}

/** An owner with several Facebook Pages says which one. */
function Choose({ state }: { state: string }) {
  const router = useRouter();
  const [got, setGot] = useState<Answer<Finished> | null>(null);
  const [page, setPage] = useState("");
  const [error, setError] = useState("");
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let here = true;
    void fetch(`/me/accounts/facebook/pages?state=${encodeURIComponent(state)}`)
      .then((r) => r.json() as Promise<Answer<Finished>>)
      .catch((): Answer<never> => ({ ok: false, status: 0, error: "We couldn’t reach 10rota. Check your connection and try again." }))
      .then((a) => here && setGot(a));
    return () => {
      here = false;
    };
  }, [state, tries]);
  const save = async () => {
    if (!page) return setError("Choose a Page");
    const done = await ask<Finished>("/me/accounts/facebook/page", { state, page });
    if (!done.ok) return setError(done.error);
    router.push(landing("facebook", done.data.post));
    router.refresh();
  };
  return (
    <>
      <Head title="Which Page?" text="Your posts will go to the one you choose." back={{ href: "/app/staff", label: "Staff" }} />
      <div className="connect">
        {!got ? (
          <section className="card" aria-busy="true">
            <Lines />
          </section>
        ) : !got.ok ? (
          <section className="card empty">
            <h2>We can’t show your Pages</h2>
            <p>{got.error}</p>
            {got.status === 410 ? (
              <Link className="b" href="/app/staff/connect/facebook">
                Start again
              </Link>
            ) : (
              <Button
                onClick={() => {
                  setGot(null);
                  setTries(tries + 1);
                }}
              >
                Try again
              </Button>
            )}
          </section>
        ) : (
          <>
            <fieldset className="field">
              <legend className="vh">Your Pages</legend>
              <div className="kinds pages">
                {got.data.pages?.map((p) => (
                  <label key={p.id}>
                    <input
                      type="radio"
                      name="page"
                      checked={page === p.id}
                      onChange={() => {
                        setPage(p.id);
                        setError("");
                      }}
                    />
                    <span>{p.name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {error && (
              <p className="err" role="alert">
                {error}
              </p>
            )}
            <Button look="go" className="start" onClick={save}>
              Connect this Page
            </Button>
          </>
        )}
      </div>
    </>
  );
}
