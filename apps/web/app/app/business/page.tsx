"use client";

import { freePostsLeft, type Action } from "@10rota/shared";
import { AboutForm, IntroForm } from "@/components/app/about";
import { Knows } from "@/components/app/knows";
import { Head, PageOf } from "@/components/app/page-of";
import { Part } from "@/components/app/part";
import { useTalk } from "@/components/ui";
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
          <Head title="Your business" text={`${ws.social.name} writes from what’s on this page.`} />
          <Part title="The basics" text="Decides what your posts talk about, and how they end.">
            {/* Drawn again when it changes somewhere else. */}
            <IntroForm
              key={JSON.stringify([business.name, business.kind, business.goal])}
              first={{ name: business.name, kind: business.goal ? business.kind : "", goal: business.goal ?? "" }}
              save="Save"
              onSave={(intro) => save({ type: "business.intro", ...intro })}
            />
          </Part>
          <Part one title="What you do" text="And who it’s for.">
            <AboutForm key={business.about + business.website + business.kind} kind={business.kind} about={business.about} website={business.website} site={false} save="Save" onSave={(a) => save({ type: "business.about", ...a })} />
          </Part>
          <Knows ws={{ business, ...ws }} />
          <Part title="Your plan" text="Plans open soon. You’ll see the price before you pay for anything.">
            <p>
              <b>{freePostsLeft({ business, ...ws })}</b> of {ws.freePosts} free posts left
            </p>
          </Part>
        </>
      )}
    </PageOf>
  );
}
