"use client";

import { PLATFORM_NAME, WHY_SHORT, showDateTime, type AccountAction, type AccountRow, type AccountsReport } from "@10rota/shared";
import Link from "next/link";
import { Brand, Button, useTalk } from "@/components/ui";
import { changeAccounts } from "@/lib/actions";

function useChange() {
  const { confirm, toast } = useTalk();
  return async (title: string, text: string, yes: string, action: AccountAction) => {
    if (!(await confirm({ title, text, yes }))) return;
    const got = await changeAccounts(action).catch(() => null);
    toast(got ? (got.ok ? got.data.said : got.error) : "We couldn’t reach 10rota. Check your connection and try again.");
  };
}

const NOTE = { on: "Posting is on", off: "Posting is off. Posts wait until it’s on", no_keys: "Its keys aren’t on the server yet" } as const;

/** One platform: how many use it, and whether posts go there. */
export function PlatformCard({ platform, state, connected }: AccountsReport["platforms"][number]) {
  const change = useChange();
  const name = PLATFORM_NAME[platform];
  const flip = () =>
    state === "on"
      ? change(`Switch off posting to ${name}?`, "Nothing goes there for any business, and nobody new can connect. Approved posts wait. Any that wait over 12 hours need the owner’s yes.", "Switch off", { type: "switch", platform, on: false })
      : change(`Switch on posting to ${name}?`, "Posts that are waiting go out now.", "Switch on", { type: "switch", platform, on: true });
  return (
    <li className="card">
      <Brand name={platform} size={32} />
      <span>
        <b>{name}</b>
        <small>{NOTE[state]}</small>
      </span>
      <span className="n">
        <b>{connected}</b>
        <small>connected</small>
      </span>
      {state !== "no_keys" && <input type="checkbox" role="switch" aria-label={`Posting to ${name}`} checked={state === "on"} onChange={flip} />}
    </li>
  );
}

const what = (r: AccountRow) => (r.what === "fine" ? "Connected" : r.what === "signed_out" ? "Signed out" : r.why ? WHY_SHORT[r.why] : "Didn’t go out");

export function AccountRows({ rows }: { rows: AccountRow[] }) {
  const change = useChange();
  const act = (r: AccountRow) => {
    const name = PLATFORM_NAME[r.platform];
    if (r.what === "signed_out")
      return r.emailed ? (
        <span className="small soft-text">Emailed today</span>
      ) : (
        <Button onClick={() => change(`Email ${r.business}?`, `We’ll tell them ${name} signed them out, with a button to connect again.`, "Send email", { type: "email", id: r.id })}>Email them</Button>
      );
    if (r.what === "failed")
      return <Button onClick={() => change(`Send this post to ${name} again?`, `${r.business} approved these words. It goes out now.`, "Send again", { type: "again", id: r.id })}>Send again</Button>;
    if (r.what === "unsure" && !r.canCheck) return <span className="small soft-text">The owner decides</span>;
    if (r.what === "unsure") return <Button onClick={() => change(`Check ${name}?`, "We look for the post there. If we can’t find it, the owner decides.", "Check it", { type: "check", id: r.id })}>Check it</Button>;
    return null;
  };
  return (
    <div className="card wide-sheet">
      <table className="sheet stacks">
        <thead>
          <tr>
            <th>Business</th>
            <th>Account</th>
            <th>What happened</th>
            <th>Last post</th>
            <th>
              <span className="vh">Action</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td data-label="Business">
                <Link className="link" href={`/admin/businesses/${r.businessId}`}>
                  {r.business}
                </Link>
              </td>
              <td data-label="Account">
                <span className="with-brand">
                  <Brand name={r.platform} size={22} />
                  {r.name || PLATFORM_NAME[r.platform]}
                </span>
              </td>
              <td data-label="What happened">
                <span className={`tag ${r.what === "fine" ? "good" : r.what === "unsure" ? "warn" : "bad"}`}>{what(r)}</span>
                <small>{showDateTime(r.at)}</small>
                {r.detail && <small>{r.detail}</small>}
              </td>
              <td data-label="Last post">{r.lastPost ? showDateTime(r.lastPost) : "None yet"}</td>
              <td className="do">{act(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
