import { PLATFORM_NAME, showDateTime, type Deletion } from "@10rota/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { PlainPage } from "@/components/app/plain-page";
import { Art } from "@/components/ui";
import { call } from "@/lib/server";

export const metadata: Metadata = { title: "Your deletion request", robots: { index: false }, referrer: "no-referrer" };

function words({ from, status }: Deletion) {
  const platform = from === "instagram" || from === "facebook" ? PLATFORM_NAME[from] : null;
  switch (status) {
    case "done":
      return platform
        ? { title: "It’s deleted", text: `We deleted your ${platform} account’s name and key, and the links to what we posted there. Nothing more goes out there.`, more: "Your 10rota account is still here. You can delete that too." }
        : { title: "Everything is deleted", text: "Your account, business, posts, leads, chats and photos are gone.", more: "" };
    case "nothing":
      return { title: "We had nothing of yours", text: `We looked, and ${platform ? `no ${platform} account of yours is connected to 10rota` : "there was nothing left to delete"}.`, more: platform ? "If you have a 10rota account, you can delete that too." : "" };
    case "refused":
      return { title: "We didn’t delete anything", text: "We couldn’t be sure this account is yours, so we left it as it is.", more: "If it is yours, ask again with the email you sign in with." };
    case "asked":
      return { title: "We have your request", text: platform ? "It isn’t done yet. Someone at 10rota is looking at it. Come back to this page to see when it’s finished." : "Open the link in your email to finish it. If no email came, someone at 10rota will look at it.", more: "" };
  }
}

export default async function Request({ params }: PageProps<"/delete-my-data/[code]">) {
  const got = await call<Deletion>(`/deletion/request/${encodeURIComponent((await params).code)}`);
  if (!got.ok && got.status !== 404) throw new Error(got.error);
  if (!got.ok)
    return (
      <PlainPage>
        <h1>We couldn’t find that request</h1>
        <p>Check the code at the end of the address. It has 12 letters and numbers.</p>
        <Link className="b go big" href="/delete-my-data">
          Delete your data
        </Link>
      </PlainPage>
    );
  const { title, text, more } = words(got.data);
  const { code, status, askedAt, doneAt } = got.data;
  return (
    <PlainPage>
      <Art name={status === "asked" ? "clock-alarm-48" : status === "refused" ? "shield-checkmark-48" : "checkmark-circle-48"} size={52} />
      <div className="stack">
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
      <dl className="card facts">
        <dt>Your code</dt>
        <dd>{code}</dd>
        <dt>Asked</dt>
        <dd>{showDateTime(askedAt)}</dd>
        {doneAt && (
          <>
            <dt>Finished</dt>
            <dd>{showDateTime(doneAt)}</dd>
          </>
        )}
      </dl>
      <p className="soft-text">Keep this page’s address if you want to look again.</p>
      {more && (
        <p>
          {more}{" "}
          <Link className="link" href="/delete-my-data">
            Delete your data
          </Link>
        </p>
      )}
    </PlainPage>
  );
}
