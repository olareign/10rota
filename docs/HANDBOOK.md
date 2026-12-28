# Handbook

## How a flow gets to staging
1. **Design and build** the flow on its own branch, from the shared parts.
2. **Automatic review:** `pnpm review`. It runs the rule tests, the server tests on a real database, types, lint and a real build, then walks every flow in
   Chrome and looks at every page on phone, tablet and desktop, light and dark. Every line must pass.
3. **Present:** the pictures in `review-pack/`, what was checked, and what was not.
4. **The owner approves.** Nothing is pushed or deployed before their yes. A change request goes back to step 1.
5. **Staging**, then the next flow.

## Where things are
| To change | Go to |
| --- | --- |
| Colours, sizes, corners | `apps/web/styles/tokens.css` |
| Timings, the shimmer loader, entrances | `apps/web/styles/motion.css` |
| Background drawings | `components/landing/backdrop.tsx`, colours `--shape` and `--shape-on` in `tokens.css` |
| The logo | `brand/make.py`, which writes `brand/final` and `components/logo.tsx` |
| Buttons, fields, tags, lists, dialog, toast | `apps/web/components/ui.tsx`, `styles/ui.css` |
| What a record looks like | `packages/shared/src/schema.ts` |
| What may happen (approve, edit, reply, limits) | `packages/shared/src/rules.ts` |
| Post ideas, sample shop | `packages/shared/src/content.ts` |
| Fixed answers, for the sample shop and when writing is off | `packages/shared/src/helper.ts` |
| How the staff write, and what they are told | `apps/api/src/prompt.ts` |
| What may never be made up, and what gets written next | `packages/shared/src/write.ts` |
| What writing may cost | Admin, Writing. The models and their prices are in `apps/api/src/claude.ts` |
| Where a post goes, and the words for what went wrong | `packages/shared/src/sends.ts` |
| Talking to Instagram, Facebook and TikTok | `apps/api/src/platforms.ts`, the only file that does |
| When and how posts are sent | `apps/api/src/sender.ts` |
| Resting a platform, posts that didn't go | Admin, Accounts |
| Prices and what each plan gives | `packages/shared/src/plans.ts` |
| Pricing, questions, steps, comparison words | `components/landing/sections.tsx` |
| Number of free posts, open or close sign-ups | Admin, Settings. No code |
| What an admin can see and do | `apps/api/src/admin.ts`, `app/admin`, `components/admin` |
| Signing in, codes, samples, password links | `apps/api/src/auth.ts` |
| The words and look of an email | `apps/api/src/letters.ts` |
| Menu, top bar, search, bell, account menu | `components/app/frame.tsx`, filled in by `shell.tsx` (owner) and `components/admin/shell.tsx` |
| Kinds of business and goals | `KINDS` and `GOALS` in `packages/shared/src/schema.ts` |
| Staff faces | `LOOKS` in the same file, pictures in `apps/web/public/staff` |
| What an admin is told about | `lib/attention.ts` |
| A form | `lib/use-form.ts` with a schema from the shared package |
| Walkthrough steps | `STEPS` in `components/app/tour.tsx` |
| Where records are kept | `apps/api/src/store.ts` and `apps/api/migrations` |

## How it fits together
    browser  ->  web app (apps/web)  ->  our server (apps/api)  ->  Postgres

1. A screen sends an `Action` with a one-time key (`lib/workspace.tsx`).
2. The web app adds the sign-in token from a cookie that scripts can't read, and passes it on (`lib/server.ts`).
3. The server locks the business's row, runs `act(workspace, action, now)` from the shared package, saves what changed and
   notes it, all in one transaction (`apps/api/src/workspace.ts`). The same key sent twice gets the first answer back.
4. The screen shows the server's answer. A higher `rev` is newer, so a late answer is ignored.

**One business can't see another.** Owner requests run as the database role `rota_app`, and row-level security shows it only
the business set for that transaction. `Db.system` skips that, so it is only for signing in, samples and the admin side.

**Who may call what.** Every route says `@For("public" | "signed-in" | "owner" | "admin")`. One without it is refused.
The server also refuses any caller without `WEB_KEY`, which only the web app has.

**Sample shops.** Each visitor gets their own copy, flagged `demo`, with no email or password, gone after a day.

**Emails.** Adding `RESEND_API_KEY` and `RESEND_FROM` switches them on. New owners confirm with a 6-digit code: 15 minutes, 5
tries, one new code every 45 seconds and 5 an hour. Until then they can look around but not approve, reply or connect. Admins
type a code each time they sign in. Every email is noted in `emails`, without its code or link, and the admin sees any that
failed. With emails off nobody is asked for a code, and an admin makes password links by hand.
On your own computer nothing is sent: `pnpm dev` keeps the emails at http://localhost:3222.

**Writing.** Adding `ANTHROPIC_API_KEY` switches it on. An ask goes: check the limits and set money aside (`budget.ts`), ask
Claude with no transaction open (`claude.ts`), check the words for anything made up, then lock the business and save, unless the
post changed meanwhile (`writing.ts`). Every ask is one line in `uses`, with its cost and never its words. Prices in `claude.ts`
are copied from platform.claude.com, so check them when changing a model.
On your own computer a pretend writer answers for free. `WRITE_FOR_REAL=yes ANTHROPIC_API_KEY=... pnpm dev` uses the real one.

**Accounts and sending.** A platform opens once both its keys and `TOKENS_KEY` are on the server; until then owners read "opens
soon". The owner signs in on the platform's own page and comes back to `/me/connected/<platform>` with a one-use code. What we get
is locked with AES-256-GCM (`seal.ts`) and no owner request can read it.

Approving a post makes one `sends` row for each place. The server looks every 15 seconds, holds a row for three minutes while
it works, and writes down each step before taking it. After a stop it first asks the platform what is there. **The rule: never
post twice.** When it can't tell, it says "Not sure it went out" and the owner decides. A post more than 12 hours late waits for a yes.
TikTok gets a draft in the owner's inbox, and we look every 15 minutes for three days to see if they posted it.

On your own computer all three are pretend, and nothing is really posted. To see something go wrong, put `#signedout`,
`#refused`, `#badpicture` or `#noanswer` in a post before approving it.

**Opening a platform for real.** Make the app in the company's name at developers.facebook.com or developers.tiktok.com. Its
return address is `<WEB_URL>/me/connected/instagram`, `/facebook` or `/tiktok`, letter for letter. Put its keys on Render. Then
connect one test account, post once and look at it there. Other people can use it only after Meta's or TikTok's review.
In Meta's settings, the data deletion address is `<WEB_URL>/meta/delete/facebook` for the Facebook app and
`<WEB_URL>/meta/delete/instagram` in Instagram's business login settings. Use the Instagram one as its deauthorize address too.
Privacy policy: `<WEB_URL>/terms`.
Changing `TOKENS_KEY` signs everyone out. New sample pictures also need a copy in `apps/web/public/photos/send`, as a JPEG
no wider than 1080 and between 4:5 and 1.91:1.

**Deleting data.** All of it is in `apps/api/src/deletion.ts`. An owner asks on `/delete-my-data` and says yes behind an emailed
link, or uses their password on the account page: the business and everything in it is deleted, not hidden. Meta's request deletes
only what came from that person's account. Each request gets a code and a page at `/delete-my-data/<code>`, and once it is settled
we don't keep who it was. Admins see the ones that broke or that our email didn't reach. A new table with a `business_id` must go
with the business (`on delete cascade`). On your own computer, open http://localhost:3224 and choose Instagram or Facebook at the
bottom to send a request the way Meta does.

## Changing the database
Add the next numbered file in `apps/api/migrations`. Never edit one that has run on staging or production. A new table with
a `business_id` needs row-level security and a policy; a test fails without it.

## Staging
Every push to `main` goes live in three places:
- **Vercel**, project `10rota`: the website only (`apps/web`).
- **Render**, service `10rota-api` in Frankfurt: the whole server (`apps/api`), as written in `render.yaml`. It updates the
  database over the direct address `MIGRATE_URL`, then starts. On the free plan it sleeps after 15 quiet minutes, so the
  website waits up to a minute for an answer and says why. **While it sleeps no post goes out**, so it needs a paid plan before real owners.
- **Neon**, project `10rota-staging` in Frankfurt: the database.

Keys live in those dashboards only.

## Running it somewhere else
Settings are in `apps/api/.env.example` and `apps/web/.env.example`; the server won't start if one is missing. Order:
`pnpm build`, `node apps/api/dist/migrate.js`, then `node apps/api/dist/main.js`, then the web app.
First admin: `node apps/api/dist/make-admin.js you@example.com`. Only the web app should be able to reach the server.

## Conventions
- Pages use `PageOf` (records), `Head`, and `List` for anything with rows.
- Dates only through `format.ts`. Record statuses only through `PostTag` and `LeadTag`.
- `Button` shows a spinner by itself while the work in its `onClick` is going.
- Anything that sends, removes or stops asks first through `useTalk().confirm`, which starts on Cancel.
- Motion uses the tokens only. Looping motion needs a pause button. All of it is off with reduced motion.
- Landing styles all sit inside `.lp`. Other class names are global, so check a short name isn't taken.
- `pnpm review --only=admin` runs just the browser checks with that word, for a quick second look.
- Plain words. Add every new flow to `scripts/review.mjs` and to the sample shop.
