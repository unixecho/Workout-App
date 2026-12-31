/**
 * The phone app's own bundle, served the way the phone serves it
 * (https://localhost, from files): set-up, then a cold start and a whole
 * workout without reception, then the sync. Needs what run.mjs needs, plus
 *   APP_API_URL=http://127.0.0.1:3100 APP_SUPABASE_URL=… APP_OUT=folder npm run app
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join } from "node:path";

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require("playwright"); } catch { playwright = require("/opt/node22/lib/node_modules/playwright"); }
const OUT = process.env.APP_OUT ?? "mobile/www";
const SHOTS = process.env.SHOTS;
const axe = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const WORDS = {
  en: { start: "Start free", name: "Dana Cohen", isNew: /^New to training/, go: "Start now, no account", resume: /Train now|^Start$/, complete: "Mark complete", finish: "Finish", saved: /Saved on your phone/, easy: "Easy", back: "Done", offline: /Offline\. Your workout is saved/, first: "No connection", retry: "Try again", del: "Delete my data", forever: /Delete forever/, today: "Today" },
  he: { start: "מתחילים בחינם", name: "דנה כהן", isNew: /^התחלה מאפס/, go: "מתחילים עכשיו, בלי חשבון", resume: /מתחילים עכשיו|^מתחילים$/, complete: "סיום תרגיל", finish: "סיום", saved: /נשמר בטלפון/, easy: "קל", back: "סיום", offline: /האימון שמור ויסתנכרן/, first: "אין חיבור", retry: "ניסיון נוסף", del: "מחיקת המידע שלי", forever: /לצמיתות/, today: "היום" },
};

async function run(browser, lang) {
  const w = WORDS[lang];
  const problems = [];
  let online = false;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: lang === "he" ? "he-IL" : "en-US", timezoneId: "Asia/Jerusalem", isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  // The phone's file server: a path without a dot is the app itself.
  await context.route("https://localhost/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const file = extname(path) ? join(OUT, path) : join(OUT, "index.html");
    if (!existsSync(file)) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  await context.route("http://127.0.0.1:*/**", (route) => (online ? route.continue() : route.abort("internetdisconnected")));
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const noise = /realtime|WebSocket|GPU stall|WebGL|swiftshader|ERR_INTERNET_DISCONNECTED/i;
  page.on("console", (m) => { if (m.type() === "error" && !noise.test(m.text())) problems.push(`console: ${m.text().slice(0, 300)}`); });
  page.on("pageerror", (e) => problems.push(`error: ${e.message.slice(0, 300)}`));
  const button = (name, exact = typeof name === "string") => page.getByRole("button", { name, exact });
  let shot = 0;
  async function look(name) {
    await page.waitForTimeout(400);
    if (SHOTS) { mkdirSync(`${SHOTS}/app-${lang}`, { recursive: true }); await page.screenshot({ path: `${SHOTS}/app-${lang}/${String(++shot).padStart(2, "0")}-${name}.png` }); }
    if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) problems.push(`${name}: scrolls sideways`);
    assert.equal(await page.evaluate(() => document.documentElement.dir), lang === "he" ? "rtl" : "ltr", `${name}: direction`);
    await page.evaluate(axe);
    const found = await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }));
    for (const v of found.violations) for (const n of v.nodes.slice(0, 3)) problems.push(`${name}: [${v.id}] ${n.target.join(" ")} ${(n.any[0]?.message ?? v.help).slice(0, 170)}`);
  }
  const saved = () => page.waitForFunction(() => localStorage.getItem("repup:saved"), null, { timeout: 60_000 });

  // The door itself: a website can't use it, a cookie means nothing, and only listed actions exist.
  const door = async (what, headers = {}, body) => { const r = await fetch(`http://127.0.0.1:3100/api/app/${what}`, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body) }); return { origin: r.headers.get("access-control-allow-origin"), json: await r.json() }; };
  assert.equal((await door("config", { origin: "https://evil.test" })).origin, null);
  assert.equal((await door("screen?path=/today", { cookie: "sb-127-auth-token=x" })).json.redirect, "/onboarding");
  assert.equal((await door("offline")).json.error, "signed_out");
  for (const name of ["constructor", "toString", "createAdminClient", "setLocale", ""]) assert.equal((await door("action", {}, { name, args: [] })).json.error, "invalid", name);
  assert.equal((await door("action", {}, { name: "logFuel", args: ["x", 1] })).json.error, "signed_out");

  // Opened for the very first time without internet: says so, then goes on.
  await page.goto("https://localhost/");
  await page.getByText(w.first).waitFor();
  await look("first-offline");
  online = true;
  await button(w.retry).click();
  await page.waitForURL("**/onboarding");
  await button(w.start).click();
  const next = page.locator(".gl-btn--main").last();
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(250);
    for (const field of await page.locator("input.gl-field, textarea.gl-field").all()) if (!(await field.inputValue())) await field.fill(w.name);
    if (await button(w.isNew, false).count()) { await button(w.isNew, false).click(); await look("level"); }
    else if (await page.locator(".pick").count()) await page.locator(".pick").first().click();
    if (await button(w.go).count()) break;
    await next.click();
  }
  await button(w.go).click();
  await page.waitForURL("**/today", { timeout: 25_000 });
  await page.getByRole("link", { name: w.resume }).first().waitFor();
  await look("today");
  await saved();

  // Underground: the app is closed and opened again without reception.
  online = false;
  await page.goto("https://localhost/");
  await page.waitForURL("**/today");
  await page.getByRole("link", { name: w.resume }).first().click();
  await page.waitForURL("**/workout/*");
  const rows = page.locator("section.gl-surf > button[aria-expanded]");
  await rows.first().waitFor();
  const total = await rows.count();
  assert.ok(total >= 5, `only ${total} exercises`);
  for (let i = 0; i < total; i++) {
    if (i === 2) { await page.reload(); await rows.first().waitFor(); assert.equal(await page.locator("section.gl-surf--ok").count(), 2, "two exercises survive a restart"); }
    if ((await rows.nth(i).getAttribute("aria-expanded")) !== "true") await rows.nth(i).click();
    await button(w.complete).click();
    await page.waitForTimeout(150);
  }
  await button(w.finish).last().click();
  await page.getByText(w.saved).waitFor();
  await look("finished-offline");
  await button(w.easy).click();
  await button(w.back).last().click();
  await page.waitForURL("**/today");
  await page.getByText(w.offline).waitFor();
  await page.locator(".fuel-quick").first().click();
  await page.getByText(/^250/).first().waitFor();
  await look("today-offline");
  await page.goto("https://localhost/library/push-up");
  await page.locator("h1").first().waitFor();
  await look("library-offline");

  // Back upstairs: everything arrives, once, and the server has counted it.
  online = true;
  await page.goto("https://localhost/today");
  await page.locator('a[href="/stats"].gl-pill', { hasText: "1" }).waitFor({ timeout: 45_000 });
  await page.getByText(w.offline).waitFor({ state: "detached" });
  await page.getByText(/^250/).first().waitFor();
  await look("today-synced");
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("CapacitorStorage.repup-queue")).jobs.length), 0);

  for (const path of ["/plan", "/fuel", "/stats", "/friends", "/profile", "/badges", "/library", "/legal/privacy"]) {
    await page.goto(`https://localhost${path}`);
    await page.locator("h1.gl-top__title").first().waitFor();
    await look(path.slice(1).replace("/", "-"));
  }
  const data = page.waitForEvent("download");
  await page.goto("https://localhost/profile");
  await page.locator(".gl-row", { hasText: lang === "he" ? "הורדת" : "Download" }).first().click();
  const file = JSON.parse(readFileSync(await (await data).path(), "utf8"));
  assert.equal(file.workouts.filter((x) => x.status === "complete").length, 1, "one finished workout");
  assert.equal(file.workouts[0].exercise_logs.length, total, "every exercise arrived once");
  assert.equal(file.workouts[0].effort, 1, "how it felt arrived");
  assert.equal(file.fuel_logs.length, 1, "one drink");
  assert.equal(file.profiles[0].experience, "new");

  // A second week on the same plan, and a full shelf of supplements.
  const db = async (path, method, body) => { const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${path}`, { method, headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, "content-type": "application/json" }, body: JSON.stringify(body) }); assert.ok(r.ok, `${path}: ${r.status}`); };
  const user = await page.evaluate(() => JSON.parse(localStorage.getItem("CapacitorStorage.repup-session")).user.id);
  const lastWeek = (iso) => new Date(Date.parse(iso) - 7 * 86_400_000).toISOString();
  await page.goto("https://localhost/plan");
  await page.locator(".gl-pill--ok").first().waitFor();
  await db(`workout_logs?user_id=eq.${user}`, "PATCH", { started_at: lastWeek(file.workouts[0].started_at), completed_at: lastWeek(file.workouts[0].completed_at) });
  await db("fuel_items", "POST", [{ user_id: user, kind: "creatine", unit: "g", daily_target: 5, step: 5, remind_hours: [9], sort: 2 }, { user_id: user, kind: "whey", unit: "scoop", daily_target: 2, step: 1, remind_hours: [18], sort: 3 }]);
  await page.reload();
  await page.locator(".gl-pill--ok").first().waitFor({ state: "detached" }); // done last week is not done this week
  await page.goto("https://localhost/today");
  await page.locator(".fuel-quick").nth(3).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, "four fuel items keep the page as wide as the phone");
  await look("today-full");
  await page.goto("https://localhost/profile");

  await button(w.del).click();
  await button(w.forever, false).last().click();
  await page.waitForURL("**/onboarding");
  await page.waitForTimeout(500);
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter((k) => /screen|session|queue|open/.test(k))), [], "nothing stays on the phone");
  await context.close();
  return problems;
}

// Only here is the server on this machine, which Chrome keeps other pages from.
const browser = await playwright.chromium.launch({ args: ["--disable-features=LocalNetworkAccessChecks", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const langs = process.argv[2] ? [process.argv[2]] : ["en", "he"];
const results = await Promise.allSettled(langs.map((l) => run(browser, l).catch(async (e) => {
  if (SHOTS) for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${SHOTS}/app-failed-${l}.png` }).catch(() => undefined);
  throw e;
})));
await browser.close();
let failed = false;
results.forEach((r, i) => {
  const unique = [...new Set(r.status === "fulfilled" ? r.value : [`stopped: ${r.reason?.stack ?? r.reason}`.slice(0, 1200)])];
  if (unique.length) failed = true;
  console.log(`app ${langs[i]}: ${unique.length ? `${unique.length} problems` : "ok"}`);
  for (const p of unique.slice(0, 40)) console.log(`  ${p}`);
});
process.exit(failed ? 1 : 0);
