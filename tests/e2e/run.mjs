/**
 * A new person's whole first day, in both languages, on a phone-sized screen:
 * front page → set-up without an account → first workout → fuel → plan →
 * settings → delete everything. Every screen is also checked for script
 * errors, sideways scrolling and accessibility (axe).
 *
 *   qa/stack.sh up            a throwaway Supabase on this machine
 *   npm run build && npm start -- -p 3100
 *   npm run test:e2e          SHOTS=folder keeps screenshots; BROWSER_CHANNEL=chrome uses the installed Chrome
 */
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require("playwright"); } catch { playwright = require("/opt/node22/lib/node_modules/playwright"); }
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const axe = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const SHOTS = process.env.SHOTS;

const WORDS = {
  en: { start: "Start free", name: "Dana Cohen", go: "Start now, no account", train: /Train now|^Start$/, complete: "Mark complete", finish: "Finish", log: /^Log set 1/, more: "More weight", done: "Workout complete", easy: "Easy", back: "Done", water: /^Add 250 ml/, undo: /^Undo last: Water/, del: "Delete my data", forever: /Delete forever/, tabs: ["Plan", "Fuel", "Stats", "Friends"] },
  he: { start: "מתחילים בחינם", name: "דנה כהן", go: "מתחילים עכשיו, בלי חשבון", train: /מתחילים עכשיו|^מתחילים$/, complete: "סיום תרגיל", finish: "סיום", log: /^רישום סט 1/, more: "יותר משקל", done: "האימון הושלם", easy: "קל", back: "סיום", water: /^הוספת 250/, undo: /^ביטול הרישום האחרון: מים/, del: "מחיקת המידע שלי", forever: /לצמיתות/, tabs: ["תוכנית", "תזונה", "נתונים", "חברים"] },
};

async function run(browser, lang) {
  const w = WORDS[lang];
  const problems = [];
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: lang === "he" ? "he-IL" : "en-US", timezoneId: "Asia/Jerusalem", isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  // The local stack has no realtime server; WebGL here runs in software.
  const noise = /realtime|WebSocket|GPU stall|WebGL|swiftshader/i;
  page.on("console", (m) => { if (m.type() === "error" && !noise.test(m.text())) problems.push(`console: ${m.text().slice(0, 300)}`); });
  page.on("pageerror", (e) => problems.push(`error: ${e.message.slice(0, 300)}`));
  const button = (name, exact = typeof name === "string") => page.getByRole("button", { name, exact });

  let shot = 0;
  async function look(name) {
    await page.waitForLoadState("networkidle").catch(() => undefined);
    await page.waitForTimeout(350);
    if (SHOTS) { mkdirSync(`${SHOTS}/${lang}`, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${lang}/${String(++shot).padStart(2, "0")}-${name}.png` }); }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (wide > 0) problems.push(`${name}: scrolls sideways by ${wide}px`);
    assert.equal(await page.evaluate(() => document.documentElement.dir), lang === "he" ? "rtl" : "ltr", `${name}: direction`);
    // evaluate() runs outside the page's CSP, so the policy stays as strict as for people.
    await page.evaluate(axe);
    const found = await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }));
    for (const v of found.violations) for (const n of v.nodes.slice(0, 4)) problems.push(`${name}: [${v.id}] ${n.target.join(" ")} ${(n.any[0]?.message ?? v.help).slice(0, 170)}`);
  }

  await page.goto(BASE);
  await look("front");
  await page.getByRole("link", { name: w.start }).first().click();
  await page.waitForURL("**/onboarding");
  await look("hello");
  await button(w.start).click();
  const next = page.locator(".gl-btn--main").last();
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(250);
    for (const field of await page.locator("input.gl-field, textarea.gl-field").all()) if (!(await field.inputValue())) await field.fill(w.name);
    const picks = page.locator(".pick");
    if (await picks.count()) await picks.first().click(); // build muscle, full gym
    await look(`setup-${i + 1}`);
    const number = page.locator(".stat-value").last();
    if (await number.count()) {
      // The filled part starts where the thumb starts: on the right in Hebrew.
      const fill = await page.locator(".stat-slider").first().evaluate((el) => el.style.getPropertyValue("--track-fill"));
      assert.match(fill, lang === "he" ? /to left/ : /to right/, "slider fill direction");
      const before = await number.innerText();
      await number.click();
      const wheel = page.getByRole("spinbutton");
      await wheel.press("ArrowDown");
      await page.waitForTimeout(700);
      await look("wheel");
      await page.getByRole("dialog").locator(".gl-btn--main").click();
      await wheel.waitFor({ state: "detached" });
      assert.notEqual(await number.innerText(), before, "the wheel changes the number");
    }
    if (await button(w.go).count()) break;
    await next.click();
  }
  await button(w.go).click();
  await page.waitForURL("**/today", { timeout: 25_000 });
  await look("today");

  await page.getByRole("link", { name: w.train }).first().click();
  await page.waitForURL("**/workout/*");
  const day = page.url().split("/").pop();
  await look("workout");
  const rows = page.locator("section.gl-surf > button[aria-expanded]");
  const total = await rows.count();
  assert.ok(total >= 5, `only ${total} exercises`);
  let weighed = false;
  for (let i = 0; i < total; i++) {
    const row = rows.nth(i);
    if ((await row.getAttribute("aria-expanded")) !== "true") await row.click();
    if (!weighed && (await button(w.more).count())) {
      weighed = true;
      for (let k = 0; k < 8; k++) await button(w.more).click();
      await button(w.log, false).click();
      await look("rest");
    }
    await button(w.complete).click();
    await page.waitForTimeout(120);
  }
  assert.ok(weighed, "no exercise asked for a weight");
  await button(w.finish).last().click();
  await page.getByText(w.done).waitFor({ timeout: 20_000 });
  await look("finished");
  await button(w.easy).click();
  await button(w.back).last().click();
  await page.waitForURL("**/today");
  await look("today-after");
  assert.match(await page.locator('a[href="/stats"].gl-pill').innerText(), /1/, "streak is 1");

  for (const tab of w.tabs) {
    await page.getByRole("navigation").getByRole("link", { name: tab }).or(page.getByRole("tab", { name: tab })).first().click();
    await page.waitForTimeout(500);
    await look(`tab-${w.tabs.indexOf(tab)}`);
    if (page.url().endsWith("/fuel")) {
      await button(w.water, false).first().click();
      await page.waitForTimeout(600);
      await page.reload();
      await page.getByText(/^250/).first().waitFor();
      await button(w.undo, false).click();
      await page.waitForTimeout(600);
    }
  }
  for (const path of ["/profile", "/badges", "/library", "/library/push-up", "/legal/privacy", "/legal/terms", "/legal/accessibility", "/legal/delete-account", "/offline"]) {
    await page.goto(BASE + path);
    await look(path.slice(1).replace("/", "-"));
  }
  await page.goto(`${BASE}/sessions/${day}`);
  await look("editor");

  const file = await page.evaluate(async () => { const r = await fetch("/api/me/export"); return { status: r.status, text: await r.text() }; });
  assert.equal(file.status, 200);
  assert.ok(file.text.includes(w.name), "the download holds the person's data");

  await page.goto(`${BASE}/profile`);
  await button(w.del).click();
  await page.waitForTimeout(400);
  await look("delete");
  const confirm = page.locator('[role="dialog"] input');
  if (await confirm.count()) await confirm.fill((await confirm.getAttribute("placeholder")) ?? "");
  await button(w.forever, false).last().click();
  await page.waitForURL((u) => u.pathname === "/", { timeout: 15_000 });
  await page.goto(`${BASE}/today`);
  assert.ok(page.url().includes("/onboarding"), "signed out after deleting");
  await context.close();
  return problems;
}

const browser = await playwright.chromium.launch({ channel: process.env.BROWSER_CHANNEL, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const langs = process.argv[2] ? [process.argv[2]] : ["en", "he"];
const results = await Promise.allSettled(langs.map((l) => run(browser, l).catch(async (e) => {
  if (SHOTS) for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${SHOTS}/failed-${l}.png` }).catch(() => undefined);
  throw e;
})));
await browser.close();
let failed = false;
results.forEach((r, i) => {
  const list = r.status === "fulfilled" ? r.value : [`stopped: ${r.reason?.stack ?? r.reason}`.slice(0, 1200)];
  const unique = [...new Set(list)];
  if (unique.length) failed = true;
  console.log(`${langs[i]}: ${unique.length ? `${unique.length} problems` : "ok"}`);
  for (const p of unique.slice(0, 60)) console.log(`  ${p}`);
});
process.exit(failed ? 1 : 0);
