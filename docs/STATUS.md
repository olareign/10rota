# Status

## Built, waiting for the owner's review
- [x] Server and database: accounts, sign-in, records, repeated and racing requests (`apps/api`)
- [x] Sign up, sign in, sign out, forgotten password (`components/app/start-flow.tsx`, `sign-in.tsx`)
- [x] Sample shop through the same server, one private copy for each visitor (`apps/api/src/auth.ts`)
- [x] Admin: overview, businesses, history, settings (`app/admin`, `apps/api/src/admin.ts`)
- [x] Emails: confirm with a code, password link, notes when a password or email changes (`apps/api/src/mail.ts`, `letters.ts`)
- [x] A code by email as the second step when an admin signs in (`apps/api/src/auth.ts`)
- [x] Account page: name, picture, email, password, sign out other devices (`components/app/account.tsx`)
- [x] Introducing the business: kind, what posts should do, about, website (`components/app/about.tsx`)
- [x] A face and name for the staff (`components/app/staffer.tsx`)
- [x] Full-width frame: grouped menu, top bar, search, what needs you, account menu (`components/app/frame.tsx`)
- [x] Landing page fitted to tablets and small laptops (`styles/landing.css`)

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
- [ ] Hearing back from Resend when an email bounces
- [ ] An owner downloading or deleting their own records. An admin can remove a business
- [ ] Plans and payment. Waiting for prices
- [ ] Final terms and privacy wording, from a lawyer
- [ ] Video, X, the sales manager
