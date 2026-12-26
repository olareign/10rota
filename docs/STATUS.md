# Status

## Built, waiting for the owner's review
- [x] Server and database: accounts, sign-in, records, repeated and racing requests (`apps/api`)
- [x] Sign up, sign in, sign out, forgotten password (`components/app/start-flow.tsx`, `sign-in.tsx`)
- [x] Sample shop through the same server, one private copy for each visitor (`apps/api/src/auth.ts`)
- [x] Admin: overview, businesses, history, settings (`app/admin`, `apps/api/src/admin.ts`)

## Built and approved
- [x] Landing page, animated, option 5 layout in Coral (`app/page.tsx`)
- [x] Sign-up form, optional setup with Skip, sample shop in one tap (`components/app/start-flow.tsx`)
- [x] Walkthrough, blurred with one button lit, replay from Home (`components/app/tour.tsx`)
- [x] Home, Posts, Leads, Staff, Ask, Business (`app/app`)
- [x] Rules with tests (`packages/shared`)
- [x] Automatic review (`scripts/review.mjs`)

## Not built
- [ ] AI writing. Posts come from a fixed set of ideas for each kind of business
- [ ] Connecting Instagram, Facebook and TikTok, sending posts, receiving real messages
- [ ] Sending email. Password links are sent by hand by an admin until then
- [ ] Confirming that an email belongs to the person who signed up. Needs email sending
- [ ] An owner downloading or deleting their own records. An admin can remove a business
- [ ] A second step at sign-in for admins
- [ ] Plans and payment. Waiting for prices
- [ ] Final terms and privacy wording, from a lawyer
- [ ] Video, X, the sales manager
