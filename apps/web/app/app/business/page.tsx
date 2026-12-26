"use client";

import { FREE_POSTS, KIND_NAME, freePostsLeft } from "@tenrota/shared";
import { Head, PageOf } from "@/components/app/page-of";
import { SellsForm } from "@/components/app/sells";
import { useDo } from "@/components/app/use-do";
import { Art } from "@/components/ui";

export default function Business() {
  const run = useDo();
  return (
    <PageOf loader="form">
      {(ws) => (
        <>
          <Head title={ws.business.name} text={KIND_NAME[ws.business.kind]} />
          <div className="cols">
            <section className="card">
              <SellsForm sells={ws.business.sells} onSave={(sells) => run({ type: "business.sells", sells })} />
            </section>
            <section className="card hire">
              <Art name="star-48" size={44} />
              <h2>Your plan</h2>
              <p className="soft-text">
                {freePostsLeft(ws)} of {FREE_POSTS} free posts left. Plans open soon, and you’ll see the price before you pay for anything.
              </p>
            </section>
          </div>
        </>
      )}
    </PageOf>
  );
}
