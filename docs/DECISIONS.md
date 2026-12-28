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
| Removing a business keeps its records | A mistake can be put right. The owner can still ask for everything to be deleted | Default |
| Stopping an account | They can read everything and change nothing | Default |
| Prices are not in the admin yet | There is nothing to sell until they are agreed | Default |
| Repository | Public, one repository for the web app and the server. Moves to Pacifylabs later | Owner |
| Hosting | Website on Vercel, server on Render, database on Neon | Owner. The server is never put on Vercel |
| Writing | Claude, on the best quality, at most $20 a month for everyone together | Owner |
| Only one file talks to Claude | `apps/api/src/claude.ts`. Another writer could take its place | Default |
| Made-up prices | The writer is told never to, and our own code checks every price, percent, phone number, link, discount and guarantee against what the owner said. It is written again once, then given up | Being told isn't enough to promise it |
| Money is set aside before asking | Each ask first books more than it usually costs, so many people at once can't pass the limit. A rare ask written twice can pass it by a few cents | Default |
| When we never hear back | What was set aside stays counted as spent | We may have been billed |
| Posts written without being asked | Asked for by the open page, never by the server, at most three waiting and never more than the free posts left | Nothing is paid for that nobody would see |
| Reading a website | Claude fetches it, only from that address. Our server never opens an address someone typed | Safer than fetching it ourselves |
| Sample shop's writing | Ready-made words | Strangers could otherwise spend the owner's money |
| Photos for posts | Made smaller in the browser (1080 px, 300 kB), kept in the database, seen only by their owner | No file storage needed yet. Move them out when the database nears its free 0.5 GB, about 1,500 photos |
| No key, switched off, or limit reached | Posts come from the ready-made ideas, as before | Nothing stops working |
| When Claude declines to write | Another Claude model is tried automatically | Default |
| Cleaner look | Figtree, white pages, thin lines. Coral only for the main button, the place you are and what needs you. Statuses are words, not pills. No picture icons on numbers | Asked for: simpler, and less like it was made by AI |
| Dates for owners | "Tomorrow, 5 PM", "Tuesday, 5 PM", "Tue 22 Dec, 5 PM". Admin records keep the full date with the time zone | People don't say minutes, years and time zones |
| Chat window | The staff member's face opens the same chat on every page, beside Ask in the menu. Phones use Ask in the bottom bar | Asked for. On a phone the face covered buttons |
| Dropdowns | One rule in `ui.css`: arrow 16 px from the edge. Our own list with a mouse, the phone's own picker by touch | Asked for |
| Saved hashtags | On the end of every new post, up to 5, starting with the business name. The writer adds at most 2 more. Saving new ones changes posts waiting to be checked, never approved ones. Any post can still be edited | Asked for, to save time. Instagram and TikTok are reported to stop at 5 |
| Business page | One subject after another, all in the same shape: heading on the left, boxes on the right (`part.tsx`) | The owner found the two uneven columns inconsistent |
| Posts as a grid | The same rows laid out as cards by CSS, chosen on the page and kept on the device | Asked for by the owner. One set of rows, so the views can't disagree |
| Collapsing the menu | Kept on the device and set before the first paint. A tablet always has the narrow menu, so it has no button there | Asked for by the owner |
| First platforms | Instagram, Facebook and TikTok. X and video later | Owner |
| Never post twice | One row for each post and place, each step written down first. When we can't tell, the owner decides | A second copy on their page is worse than a question |
| TikTok drafts | We put the post in their TikTok inbox and they tap Post | TikTok wants the person to choose who sees it, and posting directly needs its audit |
| Over 12 hours late | It waits for the owner's yes | A morning post at 2 AM looks careless |
| Connected again within 3 days | Posts missed because of the sign-out go straight away, if it is the same account | They were already approved |
| No queue service | The sender keeps its place in Postgres | One less thing to run. Change it when one server can't keep up |
| Disconnecting | We forget the key. Only TikTok is told; Meta's own way would remove our app from all of that person's Pages | Default |
| "Made with AI" label | Not set on posts | Only the words are written by AI, the pictures are theirs. Look again before video |
| What admins see of a failed post | The account, the reason and the time. Never the words | Private to the business |
| Settings on phones | In the menu under your picture, to make room for Accounts in the bottom bar | Default |
| Deleting data | Straight away and for good, after a yes behind an emailed link or with the password | Meta asks for it, and waiting would keep what someone asked us to delete |
| Instagram or Facebook asks for someone | We delete that account's name, key, links and numbers. The business, its posts' words and other accounts stay | Only that came from them. The owner can delete the rest |
| Which secret signs Instagram's request | Either of our two Meta secrets is taken | Meta's pages don't say. Only Meta and we have them |
| What is kept after deleting | A code, where it came from and when, and what the writing cost | The code is what they check. The cost keeps the month's limit honest |
| Turning a request down | Only one from our own form that nobody confirmed | Meta has already checked who is asking |
| Disconnecting also forgets post links | The post stays marked as posted, without its link | Otherwise a later request from Meta couldn't find them |

## Open questions
- Whose company name goes on the Meta and TikTok apps.
- A paid Render plan, so posts go out on time.
- Prices and AI budget.
- Moving the repository to Pacifylabs, and a paid Vercel plan before real customers.
- Domain and trademark for the name.
- Lawyer for the terms.
