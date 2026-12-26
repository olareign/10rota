/* The automatic review. `pnpm review` checks the code, builds the real app, walks every flow like a person would, and
   leaves the pictures and results in review-pack/ for the owner to approve. Nothing is pushed or deployed from here. */
import { spawn } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const web = path.join(root, "apps/web");
const need = createRequire(path.join(web, "package.json"));
const { chromium } = need("@playwright/test");
const axe = await readFile(need.resolve("axe-core/axe.min.js"), "utf8");
const PORT = 3211;
const URL = `http://localhost:${PORT}`;
const OUT = path.join(root, "review-pack");
const quick = process.argv.includes("--browser-only");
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

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
if (!quick) {
  const [built] = await Promise.all([run("Build", "pnpm build"), run("Rules tests", "pnpm test"), run("Types", "pnpm typecheck"), run("Lint", "pnpm lint")]);
  if (!built) process.exit(1);
}

const server = spawn("npx", ["next", "start", "-p", String(PORT)], { cwd: web, stdio: "ignore", detached: true });
const stop = () => {
  try {
    process.kill(-server.pid);
  } catch {
    // Already stopped.
  }
};
process.on("exit", stop);
for (let i = 0; i < 60 && !(await fetch(URL).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 250));

const browser = await chromium.launch({ channel: "chrome" });
const SIZES = { phone: [390, 844], tablet: [768, 1024], desktop: [1280, 800] };

async function open({ size = "desktop", theme = "light", motion = "reduce", ...more } = {}) {
  const [width, height] = SIZES[size];
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: motion, ...more });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(`Console: ${m.text().slice(0, 200)}`));
  page.on("pageerror", (e) => errors.push(`Crash: ${e.message.slice(0, 200)}`));
  page.on("response", (r) => r.status() >= 400 && !r.url().includes("missing") && errors.push(`${r.status()} ${r.url()}`));
  return { page, errors, context };
}
const shot = (page, name, fullPage = false) => page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: "jpeg", quality: 82, fullPage });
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
  ["staff", "/app/staff"],
  ["ask", "/app/ask"],
  ["business", "/app/business"],
];
const looks = Object.keys(SIZES).flatMap((size) => ["light", "dark"].map((theme) => async () => {
  const { page, errors, context } = await open({ size, theme });
  const problems = [];
  for (const [name, url] of [["landing", "/"], ["start", "/start"], ["terms", "/terms"]]) {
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
    await shot(page, `${name}-${size}-${theme}`, name === "landing");
  }
  await sample(page);
  for (const [name, url] of PAGES) {
    await page.goto(URL + url, { waitUntil: "networkidle" });
    problems.push(...(await inspect(page, size === "phone")).map((p) => `${name}: ${p}`));
    await shot(page, `${name}-${size}-${theme}`, true);
  }
  await context.close();
  note(`Every page, ${size}, ${theme}`, [...new Set([...problems, ...errors])]);
}));

/** A flow is a list of things a person does. It stops at the first thing that doesn't work and says what. */
const flow = (name, options, steps) => async () => {
  const { page, errors, context } = await open(options);
  const see = async (text) => page.getByText(text).first().waitFor();
  const tap = (label, role = "button") => page.getByRole(role, { name: label, exact: true }).first().click();
  try {
    await steps({ page, see, tap });
    note(name, errors);
  } catch (e) {
    await shot(page, `broken-${name.toLowerCase().replace(/\W+/g, "-")}`);
    note(name, [String(e.message).split("\n").slice(0, 4).join(" "), ...errors]);
  }
  await context.close();
};
const is = (ok, message) => {
  if (!ok) throw new Error(message);
};

const flows = [
  flow("New owner: sign up, setup, walkthrough, approve, undo", { size: "phone", motion: "no-preference" }, async ({ page, see, tap }) => {
    await page.goto(`${URL}/start`);
    await tap("Show me my post");
    await see("Enter your business name");
    await see("Tick the box to agree to the terms");
    await page.getByLabel("Business name").fill("Bola Kitchen");
    await page.getByRole("radio", { name: "Food and drinks" }).check();
    await page.getByLabel("Email").fill("bola@example.com");
    await page.getByLabel("Password", { exact: true }).fill("a long password");
    await page.getByRole("checkbox").last().check();
    await tap("Show me my post");
    await see("Help us sound like you");
    is(!(await page.evaluate(() => JSON.stringify({ ...localStorage }))).match(/a long password|bola@example/), "The email or password was stored");
    await tap("Skip for now");
    await see("When should your staff work?");
    await tap("Skip for now");
    await page.waitForURL("**/app");
    for (const [i, title] of ["Your first post is ready", "All your posts", "People who want to buy", "Your staff", "Stuck? Ask"].entries()) {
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
      await tap(i === 4 ? "Start" : "Next");
    }
    await page.reload();
    await see("Your next post is ready");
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
    await tap("Save");
    await see("Fresh words for the weekend.");
    await page.locator(".tag", { hasText: "For you to check" }).waitFor();
    await tap("Skip");
    is(await page.getByRole("button", { name: "Cancel" }).evaluate((e) => e === document.activeElement), "The question doesn’t start on Cancel");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Approve", exact: true }).waitFor();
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
    is((await page.locator(".bar .logo svg:visible").count()) === 1, "The menu shows two logos");
    await tap("See the reply", "link");
    await see("corner sofa for a small flat");
    await tap("Send reply");
    await page.locator("dialog.box").getByRole("button", { name: "Send reply" }).click();
    await see("Reply sent.");
    await page.locator(".tag", { hasText: "Contacted" }).waitFor();
    await tap("They bought");
    await page.locator(".tag", { hasText: "Won" }).waitFor();
    is((await page.getByLabel("Your reply").count()) === 0, "A closed lead still takes replies");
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
    await tap("Connect");
    await page.locator("dialog.box").getByRole("button", { name: "Connect" }).click();
    await page.locator(".toast", { hasText: "Connected." }).waitFor();
    await tap("Ask", "link");
    await tap("Will you post without me?");
    await see("Nothing goes out until you approve it. If you change");
  }),
  flow("Sample never replaces a real business without asking", {}, async ({ page, tap }) => {
    await page.goto(`${URL}/start`);
    await page.getByLabel("Business name").fill("Real Shop");
    await page.getByRole("radio", { name: "Fashion" }).check();
    await page.getByLabel("Email").fill("real@example.com");
    await page.getByLabel("Password", { exact: true }).fill("a long password");
    await page.getByRole("checkbox").last().check();
    await tap("Show me my post");
    await tap("Skip for now");
    await page.goto(URL);
    await tap("Try the sample shop");
    await tap("Cancel");
    is(await page.evaluate(() => localStorage.getItem("tenrota.workspace").includes("Real Shop")), "The real business was replaced");
  }),
  flow("Wrong links are explained", {}, async ({ page, see }) => {
    await page.goto(`${URL}/app/posts/d1`);
    await page.waitForURL("**/start");
    await sample(page);
    await page.goto(`${URL}/app/posts/missing`);
    await see("This post isn’t here");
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
    for (const [name, url] of [["home", "/app"], ["list", "/app/posts"]]) {
      await page.goto(URL + url);
      is((await page.locator(".sk").count()) > 5, `${url} has no loader`);
      await shot(page, `loader-${name}`);
    }
  }),
];

// Four at a time. Six was no faster and starved the pictures of time.
const jobs = [...looks, ...flows];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let job; (job = jobs.shift()); )
      await job().catch((e) => note("A check could not finish", [String(e.message).slice(0, 400)]));
  }),
);
await browser.close();
stop();

const failed = results.filter((r) => r.problems.length);
await writeFile(path.join(OUT, "results.json"), JSON.stringify(results, null, 2));
console.log(`\n${results.length - failed.length} of ${results.length} checks passed. Pictures are in review-pack/.`);
process.exit(failed.length ? 1 : 0);
