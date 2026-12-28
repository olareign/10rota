# Status

## Built, waiting for the owner's review
- [x] Asking us to delete everything, on the website or from the account page (`app/delete-my-data`, `components/app/deletion.tsx`)
- [x] Instagram and Facebook passing on a delete request, and a page to see what was done (`app/meta/delete`, `apps/api/src/deletion.ts`)
- [x] Admin, Deletions: what is waiting, delete now, turn down (`app/admin/deletions`)

Not checked yet: a request from the real Meta. Remove 10rota from a test account's settings and tap Send Request, once the apps exist.

## Live, waiting for the platforms' keys
- [x] Connecting and disconnecting Instagram, Facebook and TikTok (`components/app/accounts.tsx`, `apps/api/src/accounts.ts`)
- [x] Choosing where a post goes, seeing where it is, and what to do when it didn't go (`components/app/going.tsx`)
- [x] Sending on time, never twice (`apps/api/src/sender.ts`)
- [x] Emails when a platform signs them out or a post doesn't go (`apps/api/src/letters.ts`)
- [x] Admin, Accounts: who is connected, what needs a look, rest a platform, send again, check, email them (`app/admin/accounts`)

Not checked yet: real posting. All of this was tested against pretend platforms, written from Meta's and TikTok's own pages as they
were on 27 December 2026. Still needed: apps at Meta and TikTok, their reviews, the website's address confirmed at TikTok, and a server that doesn't sleep.

- [x] Asking for a change to a post, and putting it back (`components/app/post.tsx`, `apps/api/src/writing.ts`)
- [x] Posts written from what the business told us, up to three waiting at a time (`nextToWrite` in `packages/shared/src/write.ts`)
- [x] What the staff know: website, facts, photos, how it sounds, words never to use, hashtags (`components/app/knows.tsx`)
- [x] Asking for a post in the chat, and free questions (`app/app/ask`)
- [x] Admin, Writing: on or off, quality, monthly limit, asks a day, cost by business (`app/admin/writing`, `apps/api/src/budget.ts`)

Not checked yet: real writing. Everything above was tested against a pretend writer, because there is no key. Before opening it
to owners, add `ANTHROPIC_API_KEY` on Render, ask for one change, one chat post, one website and one photo, and compare the
cost on the Writing page with the bill in the Claude Console.

## Built and approved
- [x] Landing page, animated, option 5 layout in Coral (`app/page.tsx`)
- [x] Sign-up form, optional setup with Skip, sample shop in one tap (`components/app/start-flow.tsx`)
- [x] Walkthrough, blurred with one button lit, replay from Home (`components/app/tour.tsx`)
- [x] Home, Posts, Leads, Staff, Ask, Business (`app/app`)
- [x] The chat window on every page (`components/app/chat.tsx`)
- [x] Rules with tests (`packages/shared`)
- [x] Automatic review (`scripts/review.mjs`)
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

## Not built
- [ ] Receiving real messages from Instagram and Facebook
- [ ] Hearing back from Resend when an email bounces
- [ ] An owner downloading their own records
- [ ] Plans and payment. Waiting for prices
- [ ] Final terms and privacy wording, from a lawyer
- [ ] Video, X, the sales manager
