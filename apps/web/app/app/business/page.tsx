"use client";

import { KIND_NAME, freePostsLeft, type Action } from "@10rota/shared";
import { AboutForm, IntroForm } from "@/components/app/about";
import { Knows } from "@/components/app/knows";
import { Head, PageOf } from "@/components/app/page-of";
import { Art, useTalk } from "@/components/ui";
import type { Answer } from "@/lib/server";
import { useHere } from "@/lib/workspace";

export default function Business() {
  const { send } = useHere();
  const { toast } = useTalk();
  const save = async (action: Action): Promise<Answer<unknown>> => {
    const got = await send(action);
    if (!got.ok) return { ...got, status: 400 };
    toast(got.said);
    return { ok: true, data: null };
  };
  return (
    <PageOf>
      {({ business, ...ws }) => (
        <>
          <Head title={`What ${ws.social.name} knows`} text="The more you add, the more a post sounds like you." />
          <Knows ws={{ business, ...ws }} />
          <header className="head second">
            <h2>Your business</h2>
            <p className="soft-text">{business.goal ? `${business.name}, ${KIND_NAME[business.kind].toLowerCase()}` : "Tell us about it, and your posts will fit it."}</p>
          </header>
          <div className="cols even">
            <section className="card">
              {/* Drawn again when it changes somewhere else. */}
              <IntroForm
                key={JSON.stringify([business.name, business.kind, business.goal])}
                first={{ name: business.name, kind: business.goal ? business.kind : "", goal: business.goal ?? "" }}
                save="Save"
                onSave={(intro) => save({ type: "business.intro", ...intro })}
              />
            </section>
            <div className="stack soft">
              <section className="card">
                <AboutForm key={business.about + business.website + business.kind} kind={business.kind} about={business.about} website={business.website} site={false} save="Save" onSave={(a) => save({ type: "business.about", ...a })} />
              </section>
              <section className="card hire">
                <Art name="star-48" size={44} />
                <h2>Your plan</h2>
                <p className="soft-text">
                  {freePostsLeft({ business, ...ws })} of {ws.freePosts} free posts left. Plans open soon, and you’ll see the price before you pay for anything.
                </p>
              </section>
            </div>
          </div>
        </>
      )}
    </PageOf>
  );
}
