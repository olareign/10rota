"use client";

import { DELETION_FROM, DELETION_STATUS, showDateTime, type DeletionAction, type DeletionRow } from "@10rota/shared";
import Link from "next/link";
import { Button, useTalk } from "@/components/ui";
import { changeDeletion } from "@/lib/actions";

const TONE = { asked: "warn", done: "good", nothing: "", refused: "bad" } as const;
const note = (r: DeletionRow) => {
  if (r.status !== "asked") return r.doneAt && showDateTime(r.doneAt);
  if (r.from !== "form") return "It broke on our side";
  return r.emailed ? "For them to open our link" : "Our email didn’t reach them";
};

export function DeletionRows({ rows }: { rows: DeletionRow[] }) {
  const { confirm, toast } = useTalk();
  const act = async (title: string, text: string, yes: string, action: DeletionAction) => {
    if (!(await confirm({ title, text, yes }))) return;
    const got = await changeDeletion(action).catch(() => null);
    toast(got ? (got.ok ? got.data.said : got.error) : "We couldn’t reach 10rota. Check your connection and try again.");
  };
  return (
    <div className="card wide-sheet">
      <table className="sheet stacks">
        <thead>
          <tr>
            <th>Who</th>
            <th>Asked</th>
            <th>Where it is</th>
            <th>
              <span className="vh">Action</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.code}>
              <td data-label="Who">
                <span style={{ overflowWrap: "anywhere" }}>{r.who ?? "Not kept"}</span>
                <small>
                  <Link className="link" href={`/delete-my-data/${r.code}`}>
                    {r.code}
                  </Link>
                </small>
              </td>
              <td data-label="Asked">
                <span>{showDateTime(r.askedAt)}</span>
                <small>{DELETION_FROM[r.from]}</small>
              </td>
              <td data-label="Where it is">
                <span className={`tag ${TONE[r.status]}`}>{DELETION_STATUS[r.status]}</span>
                <small>{note(r)}</small>
              </td>
              <td className="do">
                {r.status === "asked" && (
                  <span className="acts pair settle">
                    {r.from === "form" && <Button onClick={() => act("Turn this down?", "Nothing is deleted. Their page says we couldn’t be sure the account is theirs.", "Turn down", { type: "refuse", code: r.code })}>Turn down</Button>}
                    <Button
                      onClick={() =>
                        r.from === "form"
                          ? act(`Delete everything of ${r.who}?`, "They haven’t opened our link, so first make sure it’s really them. Their account and business go for good.", "Delete everything", { type: "delete", code: r.code })
                          : act("Finish this request?", `We delete what came from their ${DELETION_FROM[r.from]} account. Their business stays.`, "Delete it", { type: "delete", code: r.code })
                      }
                    >
                      Delete now
                    </Button>
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
