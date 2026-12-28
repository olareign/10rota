/* The automatic review. `pnpm review` checks the code, builds the real app, walks every flow like a person would, and
   leaves the pictures and results in review-pack/ for the owner to approve. Nothing is pushed or deployed from here. */
import { spawn } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { root, startStack } from "./stack.mjs";

const web = path.join(root, "apps/web");
const need = createRequire(path.join(web, "package.json"));
const { chromium } = need("@playwright/test");
const axe = await readFile(need.resolve("axe-core/axe.min.js"), "utf8");
const PORT = 3211;
const URL = `http://localhost:${PORT}`;
const OUT = path.join(root, "review-pack");
const quick = process.argv.includes("--browser-only");
/** `--only=admin` runs the browser checks whose name has that word, for a quick second look. The full review runs all. */
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).toLowerCase() ?? "";
/** Several words can be given, with commas between them. */
const wanted = (name) => only.split(",").some((w) => name.toLowerCase().includes(w));
const results = [];
const note = (name, problems) => {
  results.push({ name, problems });
  console.log(`${problems.length ? "✗" : "✓"} ${name}${problems.map((p) => `\n    ${p}`).join("")}`);
};

const run = (name, cmd, cwd = root) =>
  new Promise((done) => {
    let out = "";
    const p = spawn(cmd, { cwd, shell: true });
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("close", (code) => {
      note(name, code ? [out.trim().split("\n").slice(-15).join("\n    ")] : []);
      done(code === 0);
    });
  });

if (!only) await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
if (!quick && !only) {
  const [built] = await Promise.all([run("Build", "pnpm build"), run("Rules tests", "pnpm --filter @10rota/shared test"), run("Server tests, on a real database", "pnpm --filter @10rota/api test"), run("Types", "pnpm typecheck"), run("Lint", "pnpm lint")]);
  if (!built) process.exit(1);
}

// Limits are off only because every check here comes from one address. The server tests cover them.
const stack = await startStack({ webPort: PORT, apiPort: 3212, mailPort: 3213, writePort: 3214, outPort: 3215, limits: "off" });
const { Client } = createRequire(path.join(root, "apps/api/package.json"))("pg");
const db = new Client({ connectionString: stack.env.DATABASE_URL });
await db.connect();
/** Brings the time to send forward for one business, so nobody waits until 5 PM. Again and again, because some looks are minutes apart. */
const due = async (name, until, seconds = 25) => {
  for (let i = 0; i < seconds * 2; i++) {
    await db.query("update sends set due_at = least(due_at, now()), next_at = least(next_at, now()) from businesses b where b.id = business_id and b.name = $1 and sends.status in ('waiting','sending')", [name]);
    const { rows } = await db.query("select s.platform, s.status from sends s join businesses b on b.id = s.business_id where b.name = $1", [name]);
    if (until(Object.fromEntries(rows.map((r) => [r.platform, r.status])))) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`${name}’s post didn’t get there in ${seconds} seconds`);
};
/** 5 PM comes, and the page that is open knows it. From here it has to notice what happens by itself. */
const itsTime = async (page, name) => {
  await db.query("update sends set due_at = now() from businesses b where b.id = business_id and b.name = $1 and sends.status = 'waiting'", [name]);
  await page.reload();
};
/** Connects an account the way an owner does, through the platform's own page. */
const connect = async (page, platform, name) => {
  await page.goto(`${URL}/app/staff/connect/${platform}`);
  await page.getByRole("button", { name: `Continue to ${name}` }).click();
  await page.getByRole("link", { name: "Allow" }).click();
};
const BOSS = { email: "boss@10rota.test", password: "the admin password" };
const bossLink = await stack.makeAdmin(BOSS.email);

const browser = await chromium.launch({ channel: "chrome" });
const SIZES = { phone: [390, 844], tablet: [768, 1024], desktop: [1280, 800], wide: [1766, 960] };

async function open({ size = "desktop", theme = "light", motion = "reduce", ...more } = {}) {
  const [width, height] = SIZES[size];
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: motion, ...more });
  // Long enough for a busy computer. A thing that never comes still fails.
  context.setDefaultTimeout(15_000);
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(`Console: ${m.text().slice(0, 200)}`));
  page.on("pageerror", (e) => errors.push(`Crash: ${e.message.slice(0, 200)}`));
  page.on("response", (r) => r.status() >= 400 && !r.url().includes("missing") && errors.push(`${r.status()} ${r.url()}`));
  return { page, errors, context };
}
const shot = (page, name, fullPage = false) => page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: "jpeg", quality: 82, fullPage, timeout: 40_000 });
const enter = async (page, { email, password }) => {
  await page.goto(`${URL}/sign-in`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
};
/** An admin also types the code that was emailed to them. Done once: asking again and again runs into our own limit on codes. */
let boss;
const enterBoss = async (page) => {
  if (boss) {
    await page.context().clearCookies();
    await page.context().addCookies(boss);
    return page.goto(`${URL}/admin`);
  }
  const before = stack.mail.codes(BOSS.email);
  await enter(page, BOSS);
  await page.waitForURL("**/confirm");
  await page.getByLabel("Your code").fill(await stack.mail.code(BOSS.email, before));
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/admin");
  boss = (await page.context().cookies()).filter((c) => c.name === "rota_session");
};
const signUp = async (page, { person, name, email, password }) => {
  await page.getByLabel("Your name").fill(person);
  await page.getByLabel("Business name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("checkbox").last().check();
  await page.getByRole("button", { name: "Start free" }).click();
};
let people = 0;
/** Signs up a business and stops at its Home page. */
const join = async (page, name) => {
  const who = { email: `owner${++people}@example.com`, password: "a long password" };
  await page.goto(`${URL}/start`);
  await signUp(page, { person: "Ada Obi", name, ...who });
  await page.getByLabel("Your code").fill(await stack.mail.code(who.email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  for (const next of ["Introduce your business", "What makes it yours?", "Meet your social media manager"]) {
    await page.getByRole("heading", { name: next }).waitFor();
    await page.getByRole("button", { name: "Skip for now" }).click();
  }
  await page.waitForURL("**/app");
  await page.locator("dialog.tour").getByRole("button", { name: "Skip" }).click();
  return who;
};
const sample = async (page) => {
  await page.goto(URL);
  await page.getByRole("button", { name: "Try the sample shop" }).first().click();
  await page.waitForURL("**/app");
  await page.locator("dialog.tour").getByRole("button", { name: "Skip" }).click();
};

/** Looks for what a careful person would: sideways scrolling, tiny buttons, small inputs, clipped words, poor contrast. */
async function inspect(page, phone) {
  await page.addScriptTag({ content: axe });
  return page.evaluate(async (phone) => {
    const bad = [];
    const name = (e) => `${e.tagName.toLowerCase()}.${String(e.className).split(" ").join(".")} "${(e.innerText || e.ariaLabel || "").slice(0, 30)}"`;
    if (document.documentElement.scrollWidth > innerWidth) bad.push(`Scrolls sideways: ${document.documentElement.scrollWidth} in ${innerWidth}`);
    for (const e of document.querySelectorAll("button, select, input:not([type=checkbox]):not([type=radio]), a.b, nav a, .picks span")) {
      const r = e.getBoundingClientRect();
      if (!r.width || e.closest(".skip")) continue;
      if (phone && r.height < 43.5) bad.push(`Hard to tap (${Math.round(r.height)}px): ${name(e)}`);
      if (e.scrollWidth > e.clientWidth + 1 && e.tagName !== "INPUT" && e.tagName !== "SELECT") bad.push(`Words cut off: ${name(e)}`);
      if (phone && e.matches("input, select") && parseFloat(getComputedStyle(e).fontSize) < 16) bad.push(`Phone will zoom in: ${name(e)}`);
    }
    const form = document.querySelector(".gate-body")?.getBoundingClientRect();
    const off = form && form.height < innerHeight - 220 ? Math.round(form.top + form.height / 2 - innerHeight / 2) : 0;
    if (Math.abs(off) > 30) bad.push(`The form is ${off}px off the middle of the screen`);
    for (const i of document.images) if (i.complete && !i.naturalWidth) bad.push(`Picture missing: ${i.src}`);
    const found = await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] });
    for (const v of found.violations) for (const n of v.nodes.slice(0, 3)) bad.push(`${v.help}: ${n.target.join(" ")} ${(n.any[0]?.message ?? "").slice(0, 150)}`);
    return bad;
  }, phone);
}

const PAGES = [
  ["home", "/app"],
  ["posts", "/app/posts"],
  ["post", "/app/posts/d1"],
  ["post-failed", "/app/posts/d6"],
  ["leads", "/app/leads"],
  ["lead", "/app/leads/l1"],
  ["lead-closed", "/app/leads/l3"],
  ["post-one-tap", "/app/posts/d7"],
  ["post-unsure", "/app/posts/d9"],
  ["staff", "/app/staff"],
  ["connect", "/app/staff/connect/instagram"],
  ["ask", "/app/ask"],
  ["business", "/app/business"],
  ["account", "/app/account"],
];
const ADMIN_PAGES = () => [
  ["admin", "/admin"],
  ["admin-businesses", "/admin/businesses"],
  ["admin-business", `/admin/businesses/${shopId}`],
  ["admin-accounts", "/admin/accounts"],
  ["admin-writing", "/admin/writing"],
  ["admin-deletions", "/admin/deletions"],
  ["admin-deletions-all", "/admin/deletions?filter=all"],
  ["admin-history", "/admin/history"],
  ["admin-settings", "/admin/settings"],
  ["admin-account", "/admin/account"],
];
const PUBLIC_PAGES = [
  ["landing", "/"],
  ["start", "/start"],
  ["terms", "/terms"],
  ["delete", "/delete-my-data"],
  ["delete-confirm", "/delete-my-data/confirm"],
  ["delete-done", "/delete-my-data/REVXEWDXNE22"],
  ["sign-in", "/sign-in"],
  ["forgot", "/forgot"],
  ["new-password", "/new-password"],
];
// Small parts, so one slow picture can't hold up or lose the rest.
const SETS = [
  ["Public", async () => {}, () => PUBLIC_PAGES],
  ["Owner", (page) => sample(page), () => PAGES],
  ["Admin", enterBoss, ADMIN_PAGES],
].filter(([who]) => wanted(`${who} pages`));
const looks = SETS.flatMap(([who, begin, pages]) => Object.keys(SIZES).flatMap((size) => (size === "wide" ? ["light"] : ["light", "dark"]).map((theme) => async () => {
  const { page, errors, context } = await open({ size, theme });
  const problems = [];
  try {
    await begin(page);
    for (const [name, url] of pages()) {
      await page.goto(URL + url, { waitUntil: "networkidle" });
      if (name === "landing") {
        // Pictures load as they come into view, so go down the page once.
        await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 500) {
            scrollTo(0, y);
            await new Promise((r) => setTimeout(r, 60));
          }
          scrollTo(0, 0);
        });
        await page.waitForLoadState("networkidle");
      }
      problems.push(...(await inspect(page, size === "phone")).map((p) => `${name}: ${p}`));
      await shot(page, `${name}-${size}-${theme}`, name === "landing" || who !== "Public");
    }
  } catch (e) {
    problems.push(`Stopped early: ${String(e.message).slice(0, 300)}`);
  }
  await context.close();
  note(`${who} pages, ${size}, ${theme}`, [...new Set([...problems, ...errors])]);
})));

/** A flow is a list of things a person does. It stops at the first thing that doesn't work and says what. */
const flow = (name, options, steps) => async () => {
  if (!wanted(name)) return;
  const { page, errors, context } = await open(options);
  const see = async (text) => page.getByText(text).first().waitFor();
  // Its words also say when the post goes out.
  const tap = (label, role = "button") => label === "Approve" ? page.locator("[data-tour=approve]").first().click() : page.getByRole(role, { name: label, exact: true }).first().click();
  try {
    await steps({ page, see, tap, errors });
    note(name, errors);
  } catch (e) {
    await shot(page, `broken-${name.toLowerCase().replace(/\W+/g, "-")}`);
    note(name, [String(e.message).split("\n").slice(0, 14).join(" "), ...errors]);
  }
  await context.close();
};
const is = (ok, message) => {
  if (!ok) throw new Error(message);
};

const flows = [
  flow("New owner: sign up, confirm email, introduce the business, walkthrough, approve, undo", { size: "phone", motion: "no-preference" }, async ({ page, see, tap }) => {
    const bola = { person: "Bola Ade", name: "Bola Apps", email: "bola@example.com", password: "a long password" };
    await page.goto(`${URL}/start`);
    await tap("Start free");
    await see("Enter your business name");
    await see("Tick the box to agree to the terms");
    await signUp(page, { ...bola, email: "bola.wrong@example.com" });
    await see("Check your email");
    await shot(page, "onboard-1-code");
    is(!(await page.evaluate(() => JSON.stringify({ ...localStorage }) + document.cookie)).match(/a long password|bola|rota_session/), "The email, password or sign-in can be read by scripts");
    await tap("Wrong address?");
    await page.getByLabel("Email").fill(bola.email);
    await tap("Send the code");
    await see("bola@example.com");
    const right = await stack.mail.code(bola.email);
    await page.getByLabel("Your code").fill(right === "111111" ? "222222" : "111111");
    await tap("Confirm my email");
    await page.locator(".err, .note.bad").first().waitFor();
    // Pasted the way an email shows it.
    await page.getByLabel("Your code").fill(`${right.slice(0, 3)} ${right.slice(3)}`);
    await tap("Confirm my email");
    await see("Introduce your business");
    await tap("Next");
    await page.locator(".err").first().waitFor();
    await page.getByRole("radio", { name: "Software and apps" }).check();
    await page.getByRole("radio", { name: "Get people to sign up" }).check();
    await shot(page, "onboard-2-business", true);
    await tap("Next");
    await see("What makes it yours?");
    await page.getByLabel("What do you do, and who for?").fill("Tools that help small shops keep their books.");
    await page.getByLabel("Website, if you have one").fill("bola.example.com");
    await shot(page, "onboard-3-about", true);
    await tap("Next");
    await see("Meet your social media manager");
    await page.getByRole("radio", { name: "Man, Kola" }).check();
    is((await page.getByLabel("Their name").inputValue()) === "Kola", "The name doesn’t follow the face");
    await page.waitForTimeout(700);
    await shot(page, "onboard-4-staff", true);
    await tap("See my first post");
    await page.waitForURL("**/app");
    for (const [i, title] of ["Your first post is ready", "All your posts", "People who want to buy", "Your staff", "Ask anything"].entries()) {
      await page.getByRole("heading", { name: title }).waitFor();
      await page.waitForTimeout(450);
      const fits = await page.evaluate(() => {
        const c = document.querySelector(".tour-card").getBoundingClientRect();
        const b = document.querySelector(".tour > b").getBoundingClientRect();
        const apart = c.bottom <= b.top || c.top >= b.bottom || c.left >= b.right || c.right <= b.left;
        return c.left >= 0 && c.right <= innerWidth && c.top >= 0 && c.bottom <= innerHeight && b.width > 20 && b.top > -9 && b.bottom < innerHeight + 9 && apart;
      });
      is(fits, `Walkthrough step ${i + 1} is off the screen or covers its button`);
      is(await page.evaluate(() => getComputedStyle(document.querySelector(".tour > i")).backdropFilter.includes("blur")), "The walkthrough doesn’t blur the page");
      await shot(page, `tour-phone-${i + 1}`);
      // Finishing is saved on the server. Reloading before that is saved may show the walkthrough once more, by design.
      const saved = i === 4 && page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
      await tap(i === 4 ? "Start" : "Next");
      if (saved) await (await saved).finished();
    }
    await page.reload();
    await see(/Good (morning|afternoon|evening), Bola/);
    await see("Kola has 3 posts ready for you to check.");
    is((await page.locator("dialog.tour[open]").count()) === 0, "The walkthrough came back after it was finished");
    await tap("Approve");
    await see("Approved.");
    await tap("Undo");
    await see("Back in review.");
    await tap("Approve");
    await page.locator("nav.menu a", { hasText: "Posts" }).click();
    await page.waitForURL("**/posts");
    await page.locator(".tag.good", { hasText: "Approved" }).waitFor();
  }),
  flow("Editing an approved post asks for approval again", {}, async ({ page, see, tap }) => {
    await sample(page);
    await page.goto(`${URL}/app/posts/d1`);
    await tap("Approve");
    await tap("Edit");
    await page.getByLabel("Words").fill("");
    await tap("Save");
    await see("Write something before you save");
    await page.getByLabel("Words").fill("Fresh words for the weekend.");
    await tap("Add my hashtags");
    is((await page.getByLabel("Words").inputValue()) === "Fresh words for the weekend.\n\n#AdaHomes #LagosHomes #MadeToOrder", "The saved hashtags weren’t added");
    is((await page.getByRole("button", { name: "Add my hashtags" }).count()) === 0, "It still offers hashtags that are already there");
    await tap("Save");
    await see("Fresh words for the weekend.");
    await page.locator(".tag", { hasText: "For you to check" }).waitFor();
    await tap("Skip");
    is(await page.getByRole("button", { name: "Cancel" }).evaluate((e) => e === document.activeElement), "The question doesn’t start on Cancel");
    await page.keyboard.press("Escape");
    await page.locator("[data-tour=approve]").waitFor();
    await tap("Skip");
    await tap("Skip post");
    await page.locator(".tag", { hasText: "Skipped" }).waitFor();
  }),
  flow("Free posts run out in plain words", {}, async ({ page, see, tap }) => {
    await sample(page);
    await tap("Approve");
    await see("Warm colours at home");
    await page.goto(`${URL}/app/posts/d2`);
    await tap("Approve");
    await see("You’ve used your free posts. Plans open soon.");
  }),
  flow("Lead: read, reply, close, join the waiting list", { size: "phone" }, async ({ page, see, tap }) => {
    await sample(page);
    is((await page.locator(".top-bar .logo svg:visible").count()) === 1, "The menu shows two logos");
    await tap("See the reply", "link");
    await see("corner sofa for a small flat");
    await tap("Send reply");
    await page.locator("dialog.box").getByRole("button", { name: "Send reply" }).click();
    await see("Reply sent.");
    await page.locator(".tag", { hasText: "Contacted" }).waitFor();
    await tap("They bought");
    await page.locator(".tag", { hasText: "Won" }).waitFor();
    is((await page.getByLabel("Your reply").count()) === 0, "A closed lead still takes replies");
    const hiddenBy = await page.getByRole("button", { name: "Join the waiting list" }).evaluate((b) => {
      scrollTo(0, 0);
      b.focus();
      return b.getBoundingClientRect().bottom - document.querySelector(".menu").getBoundingClientRect().top;
    });
    is(hiddenBy <= 0, `The bottom menu covers a button someone has moved to, by ${Math.round(hiddenBy)}px`);
    await tap("Join the waiting list");
    await see("You’re on the waiting list");
  }),
  flow("Lists: search, filter, nothing found, show all", {}, async ({ page, see, tap }) => {
    await sample(page);
    await page.goto(`${URL}/app/leads`);
    await page.getByLabel("Search leads").fill("sofa");
    await see("1 of 5 leads");
    await page.getByLabel("Show").selectOption({ label: "Won" });
    await see("Nothing matches");
    await tap("Show all leads");
    await see("5 of 5 leads");
  }),
  flow("Staff: pause, hours, connect; helper answers", { size: "phone" }, async ({ page, see, tap }) => {
    await sample(page);
    await page.goto(`${URL}/app/staff`);
    await tap("Pause");
    await page.locator("dialog.box").getByRole("button", { name: "Pause" }).click();
    await page.locator(".tag", { hasText: "Paused" }).waitFor();
    await page.getByLabel("Until").selectOption("08:00");
    await see("The end must be after the start");
    is(await page.getByRole("button", { name: "Save hours" }).isDisabled(), "Wrong hours can be saved");
    await tap("Connect TikTok", "link");
    await see("You finish each one in TikTok");
    await tap("Continue to TikTok");
    await see("TikTok is connected.");
    await tap("Disconnect TikTok");
    await page.locator("dialog.box").getByRole("button", { name: "Disconnect" }).click();
    await see("TikTok is disconnected.");
    await tap("Ask", "link");
    await page.getByLabel("Your message").fill("Will you post without me?");
    await tap("Send");
    await see("Nothing goes out until you approve it. If you change");
  }),
  flow("Accounts: connect on their page, choose a Page, choose where it goes, and it is posted", { size: "phone" }, async ({ page, see, tap }) => {
    await join(page, "Posting Shop");
    await page.goto(`${URL}/app/staff`);
    await see("will post what you approve at the time you see on it.");
    await page.locator("#accounts").screenshot({ path: path.join(OUT, "accounts-1-none.png") });
    await tap("Connect Instagram", "link");
    await see("What Amara can do");
    await tap("Continue to Instagram");
    await tap("Cancel", "link");
    await see("so nothing was connected");
    await tap("Continue to Instagram");
    await tap("Allow", "link");
    await see("Instagram is connected.");
    await see("@adahomes, connected");
    stack.outside.box.pages = [{ id: "101", name: "Posting Shop" }, { id: "102", name: "Posting Shop Abuja" }];
    // From a post, connecting brings them back to it.
    await page.goto(`${URL}/app/staff/connect/facebook?post=p1`);
    await tap("Continue to Facebook");
    await tap("Allow", "link");
    await see("Which Page?");
    await tap("Connect this Page");
    await see("Choose a Page");
    await page.getByRole("radio", { name: "Posting Shop Abuja" }).check();
    await shot(page, "accounts-2-page", true);
    await tap("Connect this Page");
    await see("Facebook is connected.");
    await page.waitForURL("**/app/posts/p1?*");
    await connect(page, "tiktok", "TikTok");
    await see("TikTok is connected.");
    await page.locator("#accounts").screenshot({ path: path.join(OUT, "accounts-3-all.png") });
    await page.goto(`${URL}/app/posts/p1`);
    const places = page.locator(".going");
    for (const name of [/Instagram/, /Facebook/, /TikTok/]) await places.getByRole("switch", { name }).uncheck();
    is(await page.locator("[data-tour=approve]").isDisabled(), "It can be approved with nowhere to go");
    for (const name of [/Instagram/, /TikTok/]) await places.getByRole("switch", { name }).check();
    await shot(page, "accounts-4-where", true);
    is(/^Approve, send (today|tomorrow) at 5 PM$/.test((await page.locator("[data-tour=approve]").innerText()).trim()), "The button doesn’t say when it goes out");
    await tap("Approve");
    await see(/^Goes out (today|tomorrow) at 5 PM$/);
    await itsTime(page, "Posting Shop");
    await due("Posting Shop", (at) => at.instagram === "sent" && at.tiktok === "inbox");
    // The page notices by itself.
    await see("One tap left on TikTok");
    await see(/^Posted today, /);
    is((await page.getByRole("link", { name: "See it on Instagram, in a new tab" }).getAttribute("href")).startsWith("http"), "The link to the post is missing");
    await shot(page, "accounts-5-sent", true);
    await tap("I’ve posted it");
    await page.locator(".tag", { hasText: "Published" }).waitFor();
    const words = await page.locator(".caption").innerText();
    const out = stack.outside.box.posts.filter((p) => p.caption === words);
    is(out.map((p) => p.platform).sort().join() === "instagram,tiktok", `It went to: ${out.map((p) => p.platform)}`);
  }),
  flow("Sending goes wrong: signed out, then sent after connecting again; not sure, and the owner decides", {}, async ({ page, see, tap }) => {
    await join(page, "Trouble Shop");
    await connect(page, "facebook", "Facebook");
    if (await page.getByText("Which Page?").isVisible().catch(() => false)) {
      await page.getByRole("radio").first().check();
      await tap("Connect this Page");
    }
    await see("Facebook is connected.");
    await page.goto(`${URL}/app/posts/p1`);
    await tap("Edit");
    await page.getByLabel("Words").fill("Trouble first #signedout");
    await tap("Save");
    await tap("Approve");
    await see("Approved.");
    await itsTime(page, "Trouble Shop");
    await due("Trouble Shop", (at) => at.facebook === "failed");
    await see("It signed you out before I could post.");
    await shot(page, "trouble-1-signed-out", true);
    await page.locator(".bell").click();
    await see("Facebook has signed you out");
    await page.keyboard.press("Escape");
    // Their side works again from here.
    stack.outside.box.next.post = ["fine"];
    await tap("Connect again", "link");
    await tap("Continue to Facebook");
    await tap("Allow", "link");
    if (await page.getByText("Which Page?").isVisible({ timeout: 3000 }).catch(() => false)) {
      await page.getByRole("radio").first().check();
      await tap("Connect this Page");
    }
    await see("Facebook is connected.");
    await due("Trouble Shop", (at) => at.facebook === "sent");
    await page.locator(".tag", { hasText: "Published" }).waitFor();
    is(stack.outside.box.posts.filter((p) => p.caption.startsWith("Trouble first")).length === 1, "It was posted more than once, or not at all");
    await page.goto(`${URL}/app/posts/p2`);
    await tap("Edit");
    await page.getByLabel("Words").fill("Trouble second #noanswer");
    await tap("Save");
    await tap("Approve");
    await see("Approved.");
    await itsTime(page, "Trouble Shop");
    await due("Trouble Shop", () => false, 12).catch(() => {});
    await see("Did it go out on Facebook?");
    await shot(page, "trouble-2-unsure", true);
    await tap("No, send it");
    await tap("Cancel");
    await tap("Yes, it’s there");
    await page.locator(".tag", { hasText: "Published" }).waitFor();
    await see("Posted by you");
  }),
  flow("Admin: connected accounts, email them, rest a platform, and it is all noted", { size: "phone" }, async ({ page, see, tap }) => {
    await enterBoss(page);
    await page.getByRole("link", { name: /accounts and posts need a look/ }).first().click();
    await page.waitForURL("**/admin/accounts");
    is((await page.locator('a[href="/admin/account"][aria-current=page]').count()) === 0, "The menu shows Account as open too");
    await db.query("update connections set emailed_at = now() - interval '2 days' where status = 'expired'");
    await page.reload();
    await page.locator("tr", { hasText: "Bisi Fabrics" }).filter({ hasText: "Signed out" }).getByRole("button", { name: "Email them" }).click();
    await tap("Send email");
    await see("Email sent.");
    await page.getByLabel("Show").selectOption("all");
    await page.getByRole("heading", { name: "All accounts" }).waitFor();
    await page.getByRole("switch", { name: "Posting to TikTok" }).click();
    await shot(page, "admin-accounts-confirm");
    await tap("Cancel");
    is(await page.getByRole("switch", { name: "Posting to TikTok" }).isChecked(), "Cancel still switched it off");
    await page.goto(`${URL}/admin/history`);
    await see("Emailed them that Instagram signed them out");
  }),
  flow("Chat window: opens on any page, keeps its place, closes with Escape", {}, async ({ page, see }) => {
    await sample(page);
    await page.goto(`${URL}/app/posts`);
    const face = page.getByRole("button", { name: "Chat with Amara" });
    const box = page.getByRole("dialog", { name: "Chat with Amara" });
    await face.click();
    await box.getByLabel("Your message").fill("half typed");
    is(await box.getByLabel("Your message").evaluate((e) => e === document.activeElement), "The message box isn’t ready to type in");
    await page.keyboard.press("Escape");
    await box.waitFor({ state: "hidden" });
    await face.click();
    is((await box.getByLabel("Your message").inputValue()) === "half typed", "Closing the chat lost what was typed");
    await box.getByRole("button", { name: "Make one about delivery" }).click();
    await see("Free delivery in Lagos");
    await shot(page, "chat-window", true);
    await box.locator(".new-post").last().click();
    await page.waitForURL("**/app/posts/*");
    await box.waitFor({ state: "detached" });
    await page.goto(`${URL}/app/ask`);
    await page.getByLabel("Your message").waitFor();
    is((await face.count()) === 0, "The chat shows twice on its own page");
  }),
  flow("Dropdowns: room around the arrow, and our own list opens", {}, async ({ page }) => {
    await sample(page);
    await page.goto(`${URL}/app/posts`);
    const show = page.getByLabel("Show", { exact: true });
    is(await show.evaluate((e) => parseFloat(getComputedStyle(e).paddingRight) >= 40), "The arrow has no room beside it");
    await show.click();
    await shot(page, "dropdown");
    await page.getByRole("option", { name: "Published" }).click();
    is((await page.locator(".rows > li").count()) === 1, "Choosing from the list didn’t filter it");
  }),
  flow("Posts: a list or a grid, kept for next time, and the same posts in both", {}, async ({ page, see }) => {
    await sample(page);
    await page.goto(`${URL}/app/posts`);
    const names = () => page.locator(".rows .row b").allInnerTexts();
    await page.locator("a.row").first().waitFor();
    const was = await names();
    const across = () => page.locator(".rows > li:has(a.row)").evaluateAll((all) => new Set(all.map((e) => Math.round(e.getBoundingClientRect().left))).size);
    is((await across()) === 1, "The list isn’t one column");
    await page.getByRole("button", { name: "Grid", exact: true }).click();
    is((await across()) === 4, "The grid isn’t four across");
    is((await names()).join() === was.join(), "The grid shows different posts");
    await shot(page, "posts-grid", true);
    await page.reload();
    await page.locator("a.row").first().waitFor();
    is((await across()) === 4, "The grid wasn’t kept");
    is((await page.getByRole("button", { name: "Grid", exact: true }).getAttribute("aria-pressed")) === "true", "The button doesn’t say which view is on");
    for (const [width, columns] of [[768, 2], [390, 2]]) {
      await page.setViewportSize({ width, height: 900 });
      is((await across()) === columns, `The grid isn’t ${columns} across at ${width}`);
      const bad = await inspect(page, width < 700);
      is(!bad.length, bad.join("; "));
      await shot(page, `posts-grid-${width}`, true);
    }
    await page.getByLabel("Search posts", { exact: true }).fill("zzzz");
    await see("Nothing matches");
  }),
  flow("Menu: collapses, stays that way, and signs out from the bottom", {}, async ({ page, tap }) => {
    await join(page, "Menu Shop");
    const wide = () => page.locator(".side-bar").evaluate((e) => Math.round(e.getBoundingClientRect().width));
    is((await wide()) === 252, "The menu doesn’t start open");
    await tap("Collapse the menu");
    is((await wide()) === 96, "The menu didn’t collapse");
    await page.reload();
    is((await wide()) === 96, "The menu opened again by itself");
    const bad = await inspect(page, false);
    is(!bad.length, bad.join("; "));
    await shot(page, "menu-collapsed");
    await tap("Expand the menu");
    is((await wide()) === 252, "The menu didn’t open again");
    await shot(page, "menu-open");
    await page.locator(".side-foot").getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL(`${URL}/`);
    await page.goto(`${URL}/app`);
    await page.waitForURL("**/sign-in");
  }),
  flow("Sample never signs you out without asking, and your business is kept", {}, async ({ page, see, tap }) => {
    const who = await join(page, "Real Shop");
    await page.goto(URL);
    await tap("Try the sample shop");
    await tap("Cancel");
    await page.goto(`${URL}/app`);
    await page.getByText("Real Shop").first().waitFor();
    await page.goto(URL);
    await tap("Try the sample shop");
    await tap("Open sample shop");
    await see("Sample shop. The people are made up");
    await page.locator("dialog.tour").getByRole("button", { name: "Skip" }).click();
    await tap("Leave");
    await page.waitForURL(`${URL}/`);
    await enter(page, who);
    await page.waitForURL("**/app");
    await see("Real Shop");
  }),
  flow("Sign in: wrong password, sign out, no way back in", { size: "phone" }, async ({ page, see, tap }) => {
    const who = await join(page, "Return Shop");
    await tap("Your account");
    await see(who.email);
    await page.locator("#me").getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL(`${URL}/`);
    await page.goto(`${URL}/app/posts`);
    await page.waitForURL("**/sign-in");
    await tap("Sign in");
    await see("Enter your password");
    await enter(page, { ...who, password: "not my password" });
    await see("That email and password don’t match.");
    await enter(page, who);
    await page.waitForURL("**/app");
    await page.goto(`${URL}/admin`);
    await page.waitForURL("**/app");
  }),
  flow("Work is there on another device, and a lost connection says so", {}, async ({ page, see, tap, errors }) => {
    const who = await join(page, "Two Phones");
    await tap("Approve");
    await see("Approved.");
    const other = await open();
    await enter(other.page, who);
    await other.page.waitForURL("**/app");
    await other.page.getByText("2 of 3").or(other.page.locator(".figures a", { hasText: "Free left" }).getByText("2")).first().waitFor();
    await other.context.close();
    await page.context().setOffline(true);
    await tap("Approve");
    await see("We couldn’t reach 10rota.");
    await page.context().setOffline(false);
    // The browser reports the dropped connection itself. That is what this check caused.
    errors.length = 0;
    await tap("Approve");
    await see("Approved.");
  }),
  flow("Forgot password: the email brings a link that works once", { size: "phone" }, async ({ page, see, tap, errors }) => {
    const who = await join(page, "Forgetful Shop");
    await page.context().clearCookies();
    await page.goto(`${URL}/forgot`);
    await page.getByLabel("Email").fill(who.email);
    await tap("Send me a link");
    await see("a link to choose a new password is on its way");
    const link = (await stack.mail.next(who.email, /password/i)).text.match(/http\S+/)[0];
    await page.goto(link);
    await page.getByLabel("New password").fill("a brand new password");
    await tap("Save password");
    await see("Your password is set");
    await page.goto("about:blank");
    await page.goto(link);
    await page.getByLabel("New password").fill("another new password");
    await tap("Save password");
    await page.locator(".note.bad").waitFor();
    errors.length = 0;
    await enter(page, { ...who, password: "a brand new password" });
    await page.waitForURL("**/app");
  }),
  flow("Not confirmed yet: looks around, but can’t approve until the code is in", {}, async ({ page, see, tap }) => {
    const email = "later@example.com";
    await page.goto(`${URL}/start`);
    await signUp(page, { person: "Lola Later", name: "Later Shop", email, password: "a long password" });
    await tap("Do this later");
    // Leaving halfway and coming back carries on with the code.
    await page.goto(`${URL}/start`);
    await see("Check your email");
    await page.goto(`${URL}/app`);
    await page.locator("dialog.tour").getByRole("button", { name: "Skip" }).click();
    await tap("Approve");
    await see("Confirm your email first.");
    await page.locator(".note").getByRole("link", { name: "Enter the code" }).click();
    await page.getByLabel("Your code").fill(await stack.mail.code(email));
    await tap("Confirm my email");
    await page.waitForURL("**/app");
    await tap("Approve");
    await see("Approved.");
  }),
  flow("Account: name, picture, password, email, other devices", { size: "phone" }, async ({ page, see, tap }) => {
    const who = await join(page, "Picture Shop");
    await page.goto(`${URL}/app/account`);
    await page.getByLabel("Your name").fill("Ngozi Eze");
    await tap("Save name");
    await see("Name saved.");
    await page.getByLabel("Choose a picture").setInputFiles(path.join(web, "public/photos/shop.jpg"));
    await see("Picture saved.");
    await page.locator(".top-bar .face.mine img").waitFor();
    is(await page.locator(".picture .face img").evaluate((i) => i.decode().then(() => i.naturalWidth === 256)), "The picture isn’t a small square");
    await page.getByLabel("Choose a picture").setInputFiles({ name: "not.jpg", mimeType: "image/jpeg", buffer: Buffer.from("hello") });
    await see("We couldn’t open that file");
    await shot(page, "account-with-picture-phone", true);
    await tap("Change password");
    await page.getByLabel("Password now", { exact: true }).fill("not my password");
    await page.getByLabel("New password", { exact: true }).fill("a different password");
    await tap("Change password");
    await page.locator(".err, .note.bad").first().waitFor();
    await page.getByLabel("Password now", { exact: true }).fill(who.password);
    await tap("Change password");
    await see("Password changed. Other devices were signed out.");
    await tap("Change email");
    await page.getByLabel("New email").fill("ngozi@example.com");
    await page.getByLabel("Your password", { exact: true }).fill("a different password");
    await tap("Send me a code");
    await page.waitForURL("**/confirm");
    await page.getByLabel("Your code").fill(await stack.mail.code("ngozi@example.com"));
    await tap("Confirm my email");
    await page.waitForURL("**/app");
    await stack.mail.next(who.email, /email/i);
    await page.goto(`${URL}/app/account`);
    await page.locator("#main").getByText("ngozi@example.com").waitFor();
    await tap("Sign out everywhere else");
    await tap("Sign them out");
    await see("You weren’t signed in anywhere else.");
  }),
  flow("Wide screens are used to the edge, and search, news and menus work", { size: "wide" }, async ({ page, see, tap }) => {
    await sample(page);
    const empty = () => page.evaluate(() => Math.round(innerWidth - Math.max(...[...document.querySelectorAll(".page .card, .page .rows")].map((e) => e.getBoundingClientRect().right))));
    for (const url of ["/app", "/app/posts", "/app/leads", "/app/staff", "/app/ask", "/app/business", "/app/account"]) {
      await page.goto(URL + url, { waitUntil: "networkidle" });
      is((await empty()) <= 50, `${url} leaves ${await empty()}px empty on the right`);
      await shot(page, `wide-${url.split("/").at(-1)}`, true);
    }
    await page.keyboard.press("/");
    await page.keyboard.type("sofa");
    await page.getByRole("option").first().waitFor();
    await shot(page, "wide-search");
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/app\/(posts|leads)\/./);
    await page.locator(".bell").click();
    await page.getByRole("heading", { name: "What needs you" }).waitFor();
    await tap("Your account");
    await shot(page, "wide-user-menu");
    await page.keyboard.press("Escape");
    is((await page.locator(".drop:popover-open").count()) === 0, "Escape doesn’t close the menu");
  }),
  flow("Staff: choose a face and a name", {}, async ({ page, see, tap }) => {
    await sample(page);
    await page.goto(`${URL}/app/staff`);
    await tap("Edit");
    await shot(page, "staff-face-and-name", true);
    await page.getByRole("radio", { name: "Woman, Zara" }).check();
    await page.getByLabel("Their name").fill("");
    await tap("Save");
    await page.locator(".err").waitFor();
    await page.getByLabel("Their name").fill("Zee");
    await tap("Save");
    await page.locator(".on-duty", { hasText: "Zee" }).waitFor();
    await page.locator(".profile h2", { hasText: "Zee" }).waitFor();
  }),
  flow("Writing in the sample: ask for a change, put it back, a post made in the chat", { size: "phone" }, async ({ page, see, tap }) => {
    await sample(page);
    const words = await page.locator(".caption").first().innerText();
    await tap("Ask Amara");
    await see("What should I change?");
    await tap("Ask");
    await see("Choose one, or say it in your own words");
    await shot(page, "write-1-ask", true);
    await page.getByRole("radio", { name: "Say what we offer" }).check();
    await page.locator(".tell").getByRole("button", { name: "Ask" }).click();
    await see("I used what you told me about prices and delivery.");
    await see("Sofas start from ₦450,000");
    await shot(page, "write-2-done", true);
    await tap("Put it back");
    await see("It’s back how it was.");
    is((await page.locator(".caption").first().innerText()) === words, "The earlier words didn’t come back");
    await page.goto(`${URL}/app/ask`);
    await see("10% off all sofas until Sunday");
    await tap("Make one about delivery");
    await see("Free delivery in Lagos");
    await shot(page, "write-3-chat", true);
    await page.locator(".new-post").last().click();
    await page.waitForURL("**/app/posts/*");
    await see("We bring it to your door");
  }),
  flow("Writing: posts are written unasked, changed on request, and a failure changes nothing", {}, async ({ page, see, tap, errors }) => {
    await join(page, "Writers Shop");
    await see("A ready-made idea");
    await page.goto(`${URL}/app/business`);
    await page.getByLabel("Add a fact").fill("We open at 9 on weekdays");
    await tap("Add");
    await page.locator(".known", { hasText: "We open at 9 on weekdays" }).waitFor();
    // Knowing one thing is enough for the staff to replace the ready-made posts, without being asked.
    await page.goto(`${URL}/app`);
    await see("Something good is waiting for you here.");
    await see("What you told Amara");
    await see("I left out the price");
    await tap("Ask Amara");
    await page.getByLabel("Tell Amara what to change").fill("Break it");
    await page.locator(".tell").getByRole("button", { name: "Ask" }).click();
    await see("Amara is writing");
    await shot(page, "write-4-writing");
    await see("Your post hasn’t changed.");
    await shot(page, "write-5-failed");
    await see("Something good is waiting for you here.");
    await tap("Ask Amara");
    await page.getByRole("radio", { name: "Shorter" }).check();
    await page.locator(".tell").getByRole("button", { name: "Ask" }).click();
    await see("Need something good? Ask us today.");
    await tap("Approve");
    await see("Approved.");
    await page.goto(`${URL}/app/ask`);
    await page.getByLabel("Your message").fill("Make a post about our opening hours");
    await tap("Send");
    await see("Done. It’s waiting for you to check.");
    await page.reload();
    await see("The post you asked for");
    is(errors.length === 0, errors.join());
  }),
  flow("What the staff know: website, facts, photos, how it sounds", { size: "phone" }, async ({ page, see, tap }) => {
    await join(page, "Knows Shop");
    await page.goto(`${URL}/app/business`);
    await tap("Read it");
    await see("Enter your website first");
    await page.getByLabel("Your website").fill("knows.example.com");
    await tap("Read it");
    await see("Keep what’s right");
    await shot(page, "knows-1-site", true);
    await page.getByRole("checkbox", { name: "We work with small shops" }).uncheck();
    await tap("Keep 2 facts");
    await page.locator(".known", { hasText: "You can order by message" }).waitFor();
    is((await page.locator(".known", { hasText: "We work with small shops" }).count()) === 0, "A fact was kept that nobody chose");
    await tap("Remove: You can order by message");
    await see("Removed.");
    await tap("Undo");
    await page.locator(".known", { hasText: "You can order by message" }).waitFor();
    await page.getByLabel("Add photos").setInputFiles([{ name: "shop.jpg", mimeType: "image/jpeg", buffer: await readFile(path.join(web, "public/photos/shop.jpg")) }, { name: "not.jpg", mimeType: "image/jpeg", buffer: Buffer.from("hello") }]);
    await see("We couldn’t open not.jpg");
    await see("1 of 40");
    is(await page.locator(".shots .own img").evaluate((i) => i.decode().then(() => i.naturalWidth > 300)), "The photo doesn’t show");
    await page.getByRole("radio", { name: "Playful" }).check();
    await page.getByLabel("Never say").fill("cheap");
    await page.locator("form", { hasText: "Never say" }).getByRole("button", { name: "Save" }).click();
    await see("Saved.");
    await page.reload();
    is(await page.getByRole("radio", { name: "Playful" }).isChecked(), "How it sounds wasn’t kept");
    await shot(page, "knows-2-full", true);
    const tags = page.locator("#hashtags");
    is((await page.getByLabel("Your hashtags").inputValue()) === "#KnowsShop", "Hashtags don’t start with the business name");
    await page.getByLabel("Your hashtags").fill("one two three four five six");
    await tags.getByRole("button", { name: "Save" }).click();
    await see("Keep it to 5");
    await page.getByLabel("Your hashtags").fill("KnowsShop, #Lagos");
    await tags.getByRole("button", { name: "Save" }).click();
    await see("Hashtags saved.");
    await page.reload();
    is((await page.getByLabel("Your hashtags").inputValue()) === "#KnowsShop #Lagos", "The hashtags weren’t kept");
    await tags.screenshot({ path: path.join(OUT, "hashtags.png") });
    await page.goto(`${URL}/app`);
    await see("#KnowsShop #Lagos");
    await page.goto(`${URL}/app/business`);
    await page.locator(".shots .own button").click();
    await page.locator("dialog.box").getByRole("button", { name: "Remove" }).click();
    await see("Photo removed.");
    await see("0 of 40");
  }),
  flow("Admin: the writing limit is checked, changed and noted", {}, async ({ page, see, tap }) => {
    await enterBoss(page);
    await page.getByRole("link", { name: "Writing" }).first().click();
    await page.waitForURL("**/admin/writing");
    await page.getByLabel("Most to spend a month").fill("lots");
    await tap("Save");
    await see("Enter an amount like 20");
    await page.getByLabel("Most to spend a month").fill("$25");
    await tap("Save");
    await page.locator("dialog.box").getByRole("button", { name: "Save" }).click();
    await see(/of \$25/);
    await page.goto(`${URL}/admin/history`);
    await see("Changed the most to spend a month from $20 to $25");
  }),
  flow("Admin: find a business, give posts, stop it, answer a forgotten password", { size: "phone" }, async ({ page, see, tap }) => {
    const owner = await open();
    const who = await join(owner.page, "Needs Help");
    await owner.page.context().clearCookies();
    await enterBoss(page);
    await page.getByRole("link", { name: /waiting to hear about the sales manager/ }).click();
    await page.waitForURL("**/admin/businesses?filter=waiting");
    await page.goto(`${URL}/admin/businesses`);
    await page.locator(".tools").getByLabel("Search businesses").fill("needs hel");
    await see("1 business");
    await page.locator("a.row", { hasText: "Needs Help" }).click();
    await page.getByLabel("How many they get").fill("9");
    await tap("Save");
    await tap("Change");
    await see("0 of 9 used");
    await tap("Make a password link");
    await tap("Make link");
    const link = await page.getByLabel("Link to send").inputValue();
    await owner.page.goto(link);
    await owner.page.getByLabel("New password").fill("a brand new password");
    await owner.page.getByRole("button", { name: "Save password" }).click();
    await owner.page.getByText("Your password is set").waitFor();
    await tap("Stop account");
    await page.locator("dialog.box").getByRole("button", { name: "Stop account" }).click();
    await see("Account stopped.");
    await enter(owner.page, { ...who, password: "a brand new password" });
    await owner.page.waitForURL("**/app");
    await owner.page.getByText("This account is stopped.").waitFor();
    await owner.page.locator("[data-tour=approve]").click();
    await owner.page.getByText("so nothing can be changed").waitFor();
    await owner.context.close();
    await page.goto(`${URL}/admin/history`);
    await see("Changed free posts from 3 to 9");
    await see("Stopped the account");
  }),
  flow("Deletion: asked for on the website, nothing goes until they say yes, then all of it", { size: "phone" }, async ({ page, see, tap }) => {
    const who = await join(page, "Going Away");
    await page.goto(URL);
    await page.getByRole("link", { name: "Delete your data" }).click();
    await page.waitForURL("**/delete-my-data");
    await tap("Send me the link");
    await see("Enter an email like");
    await page.getByLabel("Your 10rota email").fill(who.email);
    await tap("Send me the link");
    await see("Check your email");
    await shot(page, "delete-asked-phone", true);
    const link = (await stack.mail.next(who.email, /Delete your 10rota data/)).text.match(/http\S+confirm#\S+/)[0];
    await page.goto(`${URL}/delete-my-data/confirm`);
    await tap("Delete everything");
    await see("This link isn’t complete");
    await page.goto("about:blank");
    await page.goto(link);
    await tap("Delete everything");
    await shot(page, "delete-sure-phone");
    await tap("Cancel");
    is((await db.query("select from businesses where name = 'Going Away'")).rowCount === 1, "Cancel still deleted it");
    await tap("Delete everything");
    await page.locator("dialog.box").getByRole("button", { name: "Delete everything" }).click();
    await see("Everything is deleted");
    is((await db.query("select from businesses where name = 'Going Away'")).rowCount === 0, "The business is still there");
    is(!(await page.context().cookies()).some((c) => c.name === "rota_session"), "This device still has the old sign-in");
    await page.reload();
    await see("Everything is deleted");
    await page.goto(`${URL}/app`);
    await page.waitForURL("**/sign-in");
  }),
  flow("Deletion: from their account with a password, and in the sample", {}, async ({ page, see, tap }) => {
    const who = await join(page, "Leaving Now");
    await page.goto(`${URL}/app/account`);
    await tap("Delete my account");
    await tap("Delete everything");
    await see("Enter your password");
    await page.getByLabel("Your password", { exact: true }).fill(who.password);
    await tap("Delete everything");
    await page.locator("dialog.box").getByRole("button", { name: "Delete everything" }).click();
    await see("Everything is deleted");
    is((await db.query("select from businesses where name = 'Leaving Now'")).rowCount === 0, "The business is still there");
    await sample(page);
    await page.goto(`${URL}/app/account`);
    await tap("Delete my account");
    await see("This only deletes your copy of the sample shop.");
    await shot(page, "delete-sample", true);
    await tap("Delete everything");
    await page.locator("dialog.box").getByRole("button", { name: "Delete everything" }).click();
    await see("Everything is deleted");
  }),
  flow("Deletion: Instagram asks for someone, and only that account goes", { size: "phone" }, async ({ page, see }) => {
    await join(page, "Instagram Leaver");
    await connect(page, "instagram", "Instagram");
    await see("Instagram is connected.");
    // A person of its own, so other checks running now keep their accounts.
    await db.query("update connections c set person_id = '777' from businesses b where b.id = c.business_id and b.name = 'Instagram Leaver'");
    const send = (signed_request) => fetch(`${URL}/meta/delete/instagram`, { method: "POST", body: new URLSearchParams({ signed_request }) });
    is((await send(stack.outside.signed("777", { secret: "wrong" }))).status === 400, "A forged request was taken");
    const got = await send(stack.outside.signed("777"));
    const said = await got.json();
    is(got.status === 200 && Object.keys(said).sort().join() === "confirmation_code,url" && said.url === `${URL}/delete-my-data/${said.confirmation_code}`, `Meta would not understand ${JSON.stringify(said)}`);
    await page.goto(said.url);
    await see("We deleted your Instagram account’s name and key");
    await shot(page, "delete-instagram-phone", true);
    await page.goto(`${URL}/app/staff`);
    await page.locator(".accounts li", { hasText: "Instagram" }).getByText("Not connected").waitFor();
  }),
  flow("Admin: a delete request our email didn’t reach is seen, turned down and noted", { size: "phone" }, async ({ page, see, tap }) => {
    await db.query("insert into deletion_requests (code, came_from, email, emailed) values ('TURNEDXDWN22', 'form', 'not.them@example.com', false)");
    await enterBoss(page);
    await page.getByRole("link", { name: /delete requests? needs? you/ }).first().click();
    await page.waitForURL("**/admin/deletions");
    const row = page.locator("tr", { hasText: "not.them@example.com" });
    await row.getByRole("button", { name: "Delete now" }).click();
    await see("first make sure it’s really them");
    await tap("Cancel");
    await row.getByRole("button", { name: "Turn down" }).click();
    await page.locator("dialog.box").getByRole("button", { name: "Turn down" }).click();
    await see("Turned down.");
    await row.waitFor({ state: "detached" });
    await page.goto(`${URL}/delete-my-data/TURNEDXDWN22`);
    await see("We didn’t delete anything");
    await page.goto(`${URL}/admin/history`);
    await see("Turned down deletion request TURNEDXDWN22");
  }),
  flow("Wrong links are explained", {}, async ({ page, see }) => {
    await page.goto(`${URL}/app/posts/d1`);
    await page.waitForURL("**/sign-in");
    await sample(page);
    await page.goto(`${URL}/app/posts/missing`);
    await see("This post isn’t here");
  }),
  flow("Landing: the moving picture fits a tablet, and sits beside the words from 1024", {}, async ({ page }) => {
    const boxes = () => page.evaluate(() => [".win", ".pitch"].map((q) => { const { left, right, top, bottom } = document.querySelector(q).getBoundingClientRect(); return { left, right, top, bottom }; }));
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto(URL);
    const [tablet] = await boxes();
    is(tablet.left >= 0 && tablet.right <= 768, "The window is cut off on a tablet");
    await page.setViewportSize({ width: 1024, height: 768 });
    const [win, words] = await boxes();
    is(win.left > words.right - 20 && win.bottom <= 768, "At 1024 the window isn’t beside the words");
  }),
  flow("Landing plays, pauses, and shows every section", { motion: "no-preference" }, async ({ page, tap }) => {
    await page.goto(URL, { waitUntil: "networkidle" });
    for (const n of [2, 3, 0]) {
      // One full loop is 12.2 s, so a slow screenshot can miss a step and still catch it next time round.
      await page.locator(`.stage[data-step="${n}"]`).waitFor({ timeout: 15000 });
      await page.waitForTimeout(1500);
      await shot(page, `landing-play-${n}`);
    }
    await tap("Pause");
    const at = await page.locator(".stage").getAttribute("data-step");
    await page.waitForTimeout(4200);
    is(at === (await page.locator(".stage").getAttribute("data-step")), "Pause doesn’t stop the picture");
    const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect.getTiming().iterations === Infinity).length);
    is(running === 0, `${running} things still move after Pause`);
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 300) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 120));
      }
    });
    await page.waitForTimeout(1600);
    const hidden = await page.evaluate(() => [...document.querySelectorAll("[data-rv], .fan figure")].filter((e) => getComputedStyle(e).opacity !== "1").length);
    is(hidden === 0, `${hidden} parts never appeared`);
  }),
  flow("Landing: every menu link leads somewhere, answers open, no invented price", { size: "phone" }, async ({ page, see }) => {
    await page.goto(URL);
    is((await page.locator(".top .logo svg:visible").count()) === 1, "The header shows two logos");
    const lost = await page.evaluate(() => [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute("href")).filter((h) => !document.querySelector(h)));
    is(lost.length === 0, `Links to nowhere: ${lost}`);
    const drawings = await page.evaluate(() => [...document.querySelectorAll(".art")].filter((a) => a.getAttribute("aria-hidden") === "true" && getComputedStyle(a).pointerEvents === "none" && getComputedStyle(a).zIndex === "-1").length);
    is(drawings === 7, `${drawings} of 7 background drawings are behind the page and out of the way`);
    const squeezed = await page.evaluate(() => [...document.querySelectorAll(".compare tbody td")].filter((c) => c.offsetWidth < c.parentElement.clientWidth - 40).length);
    const crooked = await page.evaluate(() => [...document.querySelectorAll(".compare td:last-child")].filter((c) => Math.abs(c.querySelector("svg").getBoundingClientRect().left - c.getBoundingClientRect().left - 14) > 2).length);
    is(crooked === 0, `${crooked} ticks don't line up with their label`);
    is(squeezed === 0, `${squeezed} comparison boxes don't fill the card`);
    for (const part of await page.locator("main > section, footer").all()) {
      await part.scrollIntoViewIfNeeded();
      await page.waitForTimeout(250);
    }
    for (const img of await page.locator(".pricing img, footer img").all()) {
      await img.scrollIntoViewIfNeeded();
      await page.waitForTimeout(150);
      is(await img.evaluate((i) => i.complete && i.naturalWidth > 0), `Icon did not load: ${await img.getAttribute("src")}`);
    }
    await page.locator("#pricing").screenshot({ path: path.join(OUT, "pricing-phone.png") });
    await page.locator("#compare").screenshot({ path: path.join(OUT, "compare-phone.png") });
    await page.getByText("Do you need my passwords?").click();
    await see("so we never see them");
    const prices = await page.locator("#pricing strong").allInnerTexts();
    is(prices.join() === "Free,Price coming soon,Price coming soon", `Prices shown: ${prices}`);
    await page.locator("#questions").screenshot({ path: path.join(OUT, "faq-phone.png") });
  }),
  flow("Less motion: nothing moves by itself", {}, async ({ page }) => {
    for (const url of ["/", "/start"]) {
      await page.goto(URL + url, { waitUntil: "networkidle" });
      const n = await page.evaluate(() => document.getAnimations().length);
      is(n === 0, `${url} has ${n} animations`);
    }
  }),
  flow("Loader shows while records arrive", { javaScriptEnabled: false }, async ({ page }) => {
    const got = await fetch(`${stack.env.API_URL}/auth/sample`, { method: "POST", headers: { "x-web-key": stack.env.WEB_KEY } }).then((r) => r.json());
    await page.context().addCookies([{ name: "rota_session", value: got.token, url: URL }]);
    for (const [name, url] of [["home", "/app"], ["list", "/app/posts"]]) {
      await page.goto(URL + url);
      is((await page.locator(".sk").count()) > 5, `${url} has no loader`);
      await shot(page, `loader-${name}`);
    }
  }),
];

// The admin chooses a password from their link, and one shop exists for the admin pages to show.
const first = await open();
await first.page.goto(bossLink);
await first.page.getByLabel("New password").fill(BOSS.password);
await first.page.getByRole("button", { name: "Save password" }).click();
await first.page.getByText("Your password is set").waitFor();
await join(first.page, "Bisi Fabrics");
await first.page.goto(`${URL}/app/staff`);
await first.page.getByRole("button", { name: "Join the waiting list" }).click();
await first.page.getByText("You’re on the waiting list").first().waitFor();
// Its accounts have been in trouble, so the admin has something to look at.
await connect(first.page, "instagram", "Instagram");
await first.page.getByText("Instagram is connected.").waitFor();
await connect(first.page, "tiktok", "TikTok");
await first.page.getByText("TikTok is connected.").waitFor();
Object.assign(stack.outside.box.next, { prepare: ["signed_out"], draft: ["lost"] });
await first.page.goto(`${URL}/app/posts/p1`);
await first.page.locator("[data-tour=approve]").click();
await first.page.getByText("Approved.").waitFor();
await due("Bisi Fabrics", (at) => at.instagram === "failed" && at.tiktok === "unsure");
// One finished request to look at, and one our email didn't reach, for the admin.
await db.query("insert into deletion_requests (code, came_from, status, done_at) values ('REVXEWDXNE22', 'instagram', 'done', now())");
await db.query("insert into deletion_requests (code, came_from, email, emailed) values ('WAXTXNG22222', 'form', 'waiting@example.com', false)");
await first.page.context().clearCookies();
await enterBoss(first.page);
await first.page.goto(`${URL}/admin/businesses`);
const shopId = (await first.page.locator("a.row").first().getAttribute("href")).split("/").at(-1);
await first.context.close();

// Four at a time. Six was no faster and starved the pictures of time.
const jobs = [...looks, ...flows];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let job; (job = jobs.shift()); )
      await job().catch((e) => note("A check could not finish", [String(e.message).slice(0, 400)]));
  }),
);
await browser.close();
await db.end();
await stack.stop();

const failed = results.filter((r) => r.problems.length);
await writeFile(path.join(OUT, "results.json"), JSON.stringify(results, null, 2));
console.log(`\n${results.length - failed.length} of ${results.length} checks passed. Pictures are in review-pack/.`);
process.exitCode = failed.length ? 1 : 0;
