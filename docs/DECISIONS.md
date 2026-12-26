# Decisions

| Decision | Choice | Why, and who asked |
| --- | --- | --- |
| Look | Pinterest option 5, Coral | Owner's pick |
| Motion | Recall for the landing page, Dosinex admin for the app | Owner |
| Posting | Nothing goes out without the owner's approval of those exact words | Owner |
| Copying | A Copy button on posts, never an instruction to copy. None on leads | Owner |
| Platforms | Instagram, Facebook, TikTok. X and video later | Owner |
| Approve has Undo, not a confirm box | It is the most common tap, and it can be taken back until the post goes out | Default, can change |
| Free posts | 3, no card | Default until prices are set |
| Sample shop opens as the owner only | The product has one kind of user so far | Default |
| Dark mode | A lighter warm brown page, with a deeper footer | Owner |
| Footer | A grid like Recall: promises, links, small print, faded name | Owner |
| Logo | 10rota, “Ten on the rota”: the 0 is ten people, the coral one is on duty | Owner’s pick |
| Tiny logo | Below about 24 px the ten join into one ring | Ten dots blur at that size |
| Landing page sections | Getting started, comparison, pricing, questions | Owner |
| Paid prices | Shown as “Price coming soon” until they are agreed | Default |
| Background drawings | Ring of ten, shift path and rota bars, all from the logo. They move only with scrolling | Owner asked for SVG backgrounds |
| Name | 10rota everywhere, in the logo and in the text. It was Tenrota before | Owner |
| Landing page and app screens | Approved: “proceed with the implementation” | Owner |
| Server | NestJS and Postgres, with row-level security. No Redis or queue yet | The usual stack. Nothing needs a queue until posts are sent |
| Database on a developer's computer | Postgres from npm, started by `pnpm dev` | Real Postgres without Docker |
| Posts and leads are saved whole, as one JSON value each | The shared rules work on whole records, and the shared schema checks them on every read | Split into columns when we need to report on them |
| Emails go through Resend | The owner's account. The people using 10rota set nothing up | Owner |
| Confirming an email is a 6-digit code, not a link | It keeps someone on the page they are on, and a mail scanner can't use it up | Default |
| Not confirmed yet | They can look around and set up, but not approve, reply or connect | Default. Taste first |
| Admins type an emailed code at every sign-in | An admin can see every business | Default |
| "What do you sell?" became introducing the business | Not everyone sells: some want bookings, sign-ups or to be known | Owner |
| Forms on the right, picture on the left | | Owner |
| Signed-in pages use the full width | Like Dosinex | Owner |
| Staff faces come from SCIMS | Moved gently with CSS, still when less motion is asked for | Owner |
| Profile pictures are cut to 256 px in the browser and kept in the database | Small enough that no file storage is needed yet | Default |
| Admin can't read posts, leads or questions | Privacy. The admin sees counts and what kind of thing was done | Default |
| Removing a business keeps its records | A mistake can be put right. Full deletion comes with the lawyer's terms | Default |
| Stopping an account | They can read everything and change nothing | Default |
| Prices are not in the admin yet | There is nothing to sell until they are agreed | Default |
| Repository | Public, one repository for the web app and the server. Moves to Pacifylabs later | Owner |
| Hosting | Website on Vercel, server on Render, database on Neon | Owner. The server is never put on Vercel |

## Open questions
- Prices and AI budget.
- Moving the repository to Pacifylabs, and a paid Vercel plan before real customers.
- Domain and trademark for the name.
- Lawyer for the terms.
