# Handbook

## How a flow gets to staging
1. **Design and build** the flow on its own branch, from the shared parts.
2. **Automatic review:** `pnpm review`. It runs the rule tests, types, lint and a real build, then walks every flow in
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
| The helper's answers | `packages/shared/src/helper.ts` |
| Prices and what each plan gives | `packages/shared/src/plans.ts` |
| Pricing, questions, steps, comparison words | `components/landing/sections.tsx` |
| Number of free posts | `FREE_POSTS` in `schema.ts` |
| Walkthrough steps | `STEPS` in `components/app/tour.tsx` |
| Where records are kept | `apps/web/lib/workspace.ts` |

## How it fits together
A screen sends an `Action`. `act(workspace, action, now)` checks it and returns the new records or a plain-words error.
The screens use it today. The server will call the same function inside its transaction, so a rule is written once.
Until then `lib/workspace.ts` keeps records in the browser. It is the only file that changes when the server arrives.

## Conventions
- Pages use `PageOf` (loader and records), `Head`, and `List` for anything with rows.
- Dates only through `format.ts`. Record statuses only through `PostTag` and `LeadTag`.
- Anything that sends, removes or stops asks first through `useTalk().confirm`, which starts on Cancel.
- Motion uses the tokens only. Looping motion needs a pause button. All of it is off with reduced motion.
- Landing styles all sit inside `.lp`. Other class names are global, so check a short name isn't taken.
- Plain words. Add every new flow to `scripts/review.mjs` and to the sample shop.
