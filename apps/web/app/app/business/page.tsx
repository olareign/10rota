"use client";

import { KIND_NAME, freePostsLeft } from "@10rota/shared";
import { Head, PageOf } from "@/components/app/page-of";
import { SellsForm } from "@/components/app/sells";
import { SignOut } from "@/components/app/sign-out";
import { useDo } from "@/components/app/use-do";
import { Art } from "@/components/ui";
import { useHere } from "@/lib/workspace";

export default function Business() {
  const run = useDo();
  const { email } = useHere();
  return (
    <PageOf>
      {(ws) => (
        <>
          <Head title={ws.business.name} text={KIND_NAME[ws.business.kind]} />
          <div className="cols">
            <section className="card">
              <SellsForm sells={ws.business.sells} onSave={(sells) => run({ type: "business.sells", sells })} />
            </section>
            <div className="stack soft">
              <section className="card hire">
                <Art name="star-48" size={44} />
                <h2>Your plan</h2>
                <p className="soft-text">
                  {freePostsLeft(ws)} of {ws.freePosts} free posts left. Plans open soon, and you’ll see the price before you pay for anything.
                </p>
              </section>
              {email && (
                <section className="card hire">
                  <h2>Your account</h2>
                  <p className="soft-text">Signed in as {email}</p>
                  <SignOut />
                </section>
              )}
            </div>
          </div>
        </>
      )}
    </PageOf>
  );
}
