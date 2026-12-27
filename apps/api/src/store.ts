import { PLATFORMS, sendId, workspaceSchema, type Platform, type Send, type Workspace } from "@10rota/shared";
import type { Tx } from "./db";

/* Turns a business's rows into the one Workspace the rules work on, and writes back only what changed. */

const CHAT_KEPT = 100;

/** What real businesses can use right now. A sample can always use all of it, because nothing it does is real. */
export type Live = { writing: boolean; open: Platform[] };

/** `lock` makes a second change wait for the first, so two taps can't both use the last free post. */
export async function load(tx: Tx, id: string, live: Live, lock = false): Promise<Workspace | null> {
  const { rows } = await tx.query(`select * from businesses where id = $1 and removed_at is null ${lock ? "for no key update" : ""}`, [id]);
  const b = rows[0];
  if (!b) return null;
  // One connection answers one question at a time.
  const posts = await tx.query("select data from posts where business_id = $1 order by n", [id]);
  const leads = await tx.query("select data from leads where business_id = $1 order by n", [id]);
  const chat = await tx.query("select n, from_who, text, post_id, picks from messages where business_id = $1 order by n desc limit $2", [id, CHAT_KEPT]);
  const photos = await tx.query("select id, stock, about from photos where business_id = $1 and removed_at is null order by created_at desc, id", [id]);
  const accounts = await tx.query<{ platform: Platform; name: string; status: string }>("select platform, name, status from connections where business_id = $1", [id]);
  const sends = await tx.query("select post_id, platform, status, due_at, at, link, why, mine from sends where business_id = $1 order by due_at, post_id, platform", [id]);
  return workspaceSchema.parse({
    v: 1,
    demo: b.demo,
    rev: b.rev,
    stopped: b.stopped_at !== null,
    freePosts: b.free_posts,
    business: { name: b.name, kind: b.kind, goal: b.goal, about: b.about, website: b.website },
    social: b.social,
    accounts: Object.fromEntries(PLATFORMS.map((p) => [p, accounts.rows.find((a) => a.platform === p)?.status ?? "off"])),
    names: Object.fromEntries(accounts.rows.map((a) => [a.platform, a.name])),
    open: b.demo ? [...PLATFORMS] : live.open,
    sends: sends.rows.map((s) => ({ id: sendId(s.post_id, s.platform), post: s.post_id, platform: s.platform, status: s.status, due: s.due_at.toISOString(), at: s.at?.toISOString() ?? null, link: s.link, why: s.why, mine: s.mine })),
    salesWaiting: b.sales_waiting_at !== null,
    tourSeen: b.tour_seen,
    knows: b.knows,
    photos: photos.rows.map((p) => ({ id: p.id, src: p.stock ?? photoAt(p.id), about: p.about })),
    writing: b.demo || live.writing,
    posts: posts.rows.map((r) => r.data),
    leads: leads.rows.map((r) => r.data),
    chat: chat.rows.reverse().map((r) => ({ id: `c${r.n}`, from: r.from_who, text: r.text, post: r.post_id, picks: r.picks })),
  });
}

/** Where the owner's browser finds a photo. The website asks us for it, so only they can open it. */
export const photoAt = (id: string) => `/me/photos/${id}`;

/** The rules never change a record in place, so anything that is a new object is something to write. */
export async function save(tx: Tx, id: string, old: Workspace, now: Workspace) {
  await tx.query(
    `update businesses set rev = $6, about = $2, name = $7, kind = $8, goal = $9, website = $10, knows = $11, social = $3, tour_seen = $4,
       sales_waiting_at = case when $5 then coalesce(sales_waiting_at, now()) end
     where id = $1`,
    [id, now.business.about, now.social, now.tourSeen, now.salesWaiting, now.rev, now.business.name, now.business.kind, now.business.goal, now.business.website, now.knows],
  );
  await records(tx, "posts", id, now.posts, old.posts);
  await records(tx, "leads", id, now.leads, old.leads);
  for (const s of now.sends) if (!old.sends.includes(s)) await saveSend(tx, id, s);
  const last = old.chat.at(-1)?.id;
  const from = last ? now.chat.findIndex((m) => m.id === last) + 1 : 0;
  for (const m of now.chat.slice(from))
    await tx.query("insert into messages (business_id, n, from_who, text, post_id, picks) values ($1, $2, $3, $4, $5, $6)", [id, Number(m.id.slice(1)), m.from, m.text, m.post, m.picks]);
}

/** Whoever was working on it has lost it. One that is asked to wait also starts from the beginning, with nothing left of an earlier try. */
async function saveSend(tx: Tx, id: string, s: Send) {
  await tx.query(
    `insert into sends (business_id, post_id, platform, status, due_at, at, link, why, mine) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     on conflict (business_id, post_id, platform) do update set status = excluded.status, due_at = excluded.due_at, at = excluded.at, link = excluded.link,
       why = excluded.why, mine = excluded.mine, lease = null, lease_until = null, next_at = null`,
    [id, s.post, s.platform, s.status, s.due, s.at, s.link, s.why, s.mine],
  );
  if (s.status === "waiting")
    await tx.query(
      `update sends set step = '', tries = 0, started_at = null, outside_id = null, detail = null, told_at = null, pic = gen_random_uuid()
       where business_id = $1 and post_id = $2 and platform = $3`,
      [id, s.post, s.platform],
    );
}

async function records(tx: Tx, table: "posts" | "leads", id: string, now: readonly { id: string }[], old: readonly { id: string }[]) {
  for (const [n, item] of now.entries())
    if (!old.includes(item))
      await tx.query(
        `insert into ${table} (business_id, id, n, data) values ($1, $2, $3, $4) on conflict (business_id, id) do update set data = excluded.data`,
        [id, item.id, n, JSON.stringify(item)],
      );
}

/** Makes the rows for a new business. `hours` is given for a sample only: how long before it can be cleared. */
export async function create(tx: Tx, ws: Workspace, hours?: number): Promise<string> {
  const { rows } = await tx.query<{ id: string }>(
    `insert into businesses (demo, name, kind, social, accounts, free_posts, expires_at)
     values ($1, $2, $3, $4, $5, $6, now() + make_interval(hours => $7)) returning id`,
    [ws.demo, ws.business.name, ws.business.kind, ws.social, ws.accounts, ws.freePosts, hours ?? null],
  );
  const id = rows[0]!.id;
  // A real business starts with none. A sample shows ours.
  for (const p of ws.photos) await tx.query("insert into photos (business_id, stock, about) values ($1, $2, $3)", [id, p.src, p.about]);
  // Real businesses connect their own. A sample's are only names.
  for (const p of PLATFORMS) if (ws.accounts[p] !== "off") await tx.query("insert into connections (business_id, platform, name, status) values ($1, $2, $3, $4)", [id, p, ws.names[p] ?? ws.business.name, ws.accounts[p]]);
  await save(tx, id, { ...ws, posts: [], leads: [], chat: [], sends: [] }, ws);
  return id;
}
