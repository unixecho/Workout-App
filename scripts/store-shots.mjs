/**
 * The pictures for the App Store and Google Play, taken from the real phone
 * app with a made-up person's six weeks of training. Needs what
 * tests/e2e/app.mjs needs, and the local stack's variables. Writes store/.
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join } from "node:path";

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require("playwright"); } catch { playwright = require("/opt/node22/lib/node_modules/playwright"); }
const OUT = process.env.APP_OUT ?? "mobile/www";
const DB = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!DB?.startsWith("http://127.0.0.1")) throw new Error("only against the local stack");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const rest = async (path, body, headers = {}) => {
  const r = await fetch(`${DB}/rest/v1/${path}`, { method: body ? "POST" : "GET", headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json", prefer: "return=representation", ...headers }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(`${path}: ${await r.text()}`);
  return r.json();
};

const TEXT = {
  en: { start: "Start free", name: "Maya", go: "Start now, no account", regular: /^I train regularly/, train: /Train now|^Start$/, why: "Hike with my kids without stopping", tagline: "Your personal trainer, always with you",
    shots: { today: "A coach that\nknows your day", workout: "Every exercise\nin 3D", plan: "A plan for your\ngym, home or park", stats: "Watch yourself\nget stronger", fuel: "Water, protein,\ncreatine: on track" } },
  he: { start: "מתחילים בחינם", name: "מאיה", go: "מתחילים עכשיו, בלי חשבון", regular: /^אימונים קבועים/, train: /מתחילים עכשיו|^מתחילים$/, why: "לטייל עם הילדים בלי לעצור", tagline: "המאמן האישי שתמיד איתך",
    shots: { today: "מאמן שיודע\nמה היום", workout: "כל תרגיל\nבתלת־ממד", plan: "תוכנית לחדר כושר,\nלבית או לפארק", stats: "רואים איך\nמתחזקים", fuel: "מים, חלבון\nוקריאטין במעקב" } },
};
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const STORES = { "app-store": [1320, 2868], "google-play": [1080, 1920] };
const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const back = "background: radial-gradient(90% 60% at 100% 0%, rgba(61,139,253,.5), transparent 70%), radial-gradient(90% 50% at 0% 100%, rgba(48,209,88,.32), transparent 70%), #0a0d12; color: #f2f4f7; font-family: Heebo, Inter, system-ui, sans-serif;";
const font = `<style>@font-face{font-family:Heebo;src:url(data:font/woff2;base64,${readFileSync("src/app/fonts/heebo-hebrew.woff2").toString("base64")}) format("woff2");font-weight:100 900;unicode-range:U+0590-05FF,U+200C-2010,U+20AA,U+FB1D-FB4F}[dir=rtl] h1{letter-spacing:normal!important}</style>`;

/** Six weeks of getting stronger, three to four workouts a week. */
async function history(userId) {
  const [plan] = await rest(`plans?user_id=eq.${userId}&status=eq.active&select=id,plan_days(id,day_of_week,is_rest_day,session_exercises(exercise_id,is_warmup,is_cooldown,dose_type,sets,reps_min,exercises(equipment)))`);
  const days = plan.plan_days.filter((d) => !d.is_rest_day);
  const today = (new Date().getDay() + 6) % 7;
  for (let week = 6; week >= 0; week--) for (const d of days) {
    const ago = week * 7 + today - d.day_of_week;
    if (ago <= 0 || (week === 4 && d === days.at(-1))) continue;
    const at = new Date(Date.now() - ago * 86_400_000);
    const minutes = 41 + ((ago * 7) % 14);
    const [log] = await rest("workout_logs", { user_id: userId, plan_day_id: d.id, status: "complete", started_at: at.toISOString(), completed_at: new Date(at.getTime() + minutes * 60_000).toISOString(), duration_seconds: minutes * 60, total_reps: 118 + (ago % 9) * 4, effort: 2 });
    await rest("exercise_logs", d.session_exercises.map((e, i) => {
      const main = !e.is_warmup && !e.is_cooldown && e.dose_type === "reps";
      const weight = main && e.exercises.equipment === "full_gym" ? 25 + i * 7.5 + Math.round((6 - week) * 0.9) * 2.5 : undefined;
      return { workout_log_id: log.id, exercise_id: e.exercise_id, sets_completed: Array.from({ length: e.sets }, () => (e.dose_type === "time" ? { seconds: 30 } : { reps: e.reps_min + 2, ...(weight && { weight }) })) };
    }));
  }
  await rest("weigh_ins", [72.4, 72.1, 71.7, 71.5, 71.0, 70.6].map((kg, i) => ({ user_id: userId, weight_kg: kg, logged_at: new Date(Date.now() - (35 - i * 7) * 86_400_000).toISOString() })));
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  await rest("streaks?on_conflict=user_id", { user_id: userId, current_streak: 23, longest_streak: 23, freeze_count: 1, last_credited_date: yesterday }, { prefer: "resolution=merge-duplicates,return=representation" });
  const badges = await rest("badges?key=in.(first_rep,10_workouts)&select=id");
  await rest("user_badges?on_conflict=user_id,badge_id", badges.map((b) => ({ user_id: userId, badge_id: b.id, earned_at: new Date().toISOString() })), { prefer: "resolution=merge-duplicates,return=representation" });
  await rest("fuel_items", [{ user_id: userId, kind: "creatine", unit: "g", daily_target: 5, step: 5, remind_hours: [9], sort: 3 }, { user_id: userId, kind: "whey", unit: "scoop", daily_target: 2, step: 1, remind_hours: [18], sort: 2 }]);
  const items = await rest(`fuel_items?user_id=eq.${userId}&select=id,kind,step,daily_target`);
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" });
  await rest("fuel_logs", items.flatMap((f, n) => Array.from({ length: 7 }, (_, i) => ({ user_id: userId, item_id: f.id, amount: f.daily_target * (i ? [1, 0.8, 1, 0.9, 1, 0.7][(i + n) % 6] : f.kind === "whey" ? 0.5 : 0.7), local_date: date.format(new Date(Date.now() - i * 86_400_000)) }))));
}

const browser = await playwright.chromium.launch({ args: ["--disable-features=LocalNetworkAccessChecks", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
await Promise.all(Object.entries(TEXT).map(async ([lang, w]) => {
  const context = await browser.newContext({ viewport: { width: 400, height: 868 }, deviceScaleFactor: 3, locale: lang === "he" ? "he-IL" : "en-US", timezoneId: "Asia/Jerusalem", isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  await context.route("https://localhost/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const file = extname(path) ? join(OUT, path) : join(OUT, "index.html");
    return existsSync(file) ? route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", body: readFileSync(file) }) : route.fulfill({ status: 404, body: "" });
  });
  const page = await context.newPage();
  const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" });
  await page.goto("https://localhost/");
  await button(w.start).click();
  for (let i = 0; i < 9; i++) {
    await page.waitForTimeout(200);
    const fields = page.locator("input.gl-field, textarea.gl-field");
    if (await fields.count()) { await fields.first().fill(w.name); await fields.last().fill(w.why); }
    if (await button(w.regular).count()) await button(w.regular).click();
    else if (await page.locator(".pick").count()) await page.locator(".pick").first().click();
    // Train on the day the pictures are taken, whatever day that is.
    const chips = page.locator('[role="group"] .gl-chip');
    if ((await chips.count()) === 7) for (const c of await chips.all()) if ((await c.getAttribute("aria-pressed")) === "false" && (await page.locator('[role="group"] .gl-chip[aria-pressed="true"]').count()) < 5) await c.click();
    if (await button(w.go).count()) break;
    await page.locator(".gl-btn--main").last().click();
  }
  await button(w.go).click();
  await page.waitForURL("**/today");
  const session = await page.evaluate(() => JSON.parse(localStorage.getItem("CapacitorStorage.repup-session")));
  await history(session.user.id);

  const raw = {};
  for (const name of Object.keys(w.shots)) {
    await page.goto(`https://localhost/${name === "workout" ? "today" : name}`);
    await page.waitForTimeout(1500);
    // A guest's reminder to save is right in the app, but not what a picture is for.
    if (name === "workout") {
      await page.getByRole("link", { name: w.train }).first().click();
      const rows = page.locator("section.gl-surf > button[aria-expanded]");
      await rows.nth(2).click();
      await page.waitForTimeout(3500);
      await rows.nth(2).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 92));
      await page.waitForTimeout(900);
    }
    if (name === "today") await page.locator("section", { hasText: "Google" }).last().evaluate((el) => el.remove()).catch(() => undefined);
    raw[name] = (await page.screenshot()).toString("base64");
  }

  const frame = await browser.newPage();
  for (const [store, [width, height]] of Object.entries(STORES)) {
    const dir = `store/${store}/${lang}`;
    mkdirSync(dir, { recursive: true });
    await frame.setViewportSize({ width, height });
    let n = 0;
    for (const [name, text] of Object.entries(w.shots)) {
      const u = width / 100;
      await frame.setContent(`${font}<body dir="${lang === "he" ? "rtl" : "ltr"}" style="margin:0;height:100vh;overflow:hidden;${back}"><h1 style="margin:${u * 7}px ${u * 7}px ${u * 5}px;font-size:${u * 9.2}px;line-height:1.08;letter-spacing:-.03em;white-space:pre-line;text-align:center">${escape(text)}</h1><img src="data:image/png;base64,${raw[name]}" style="display:block;width:${u * (store === "app-store" ? 84 : 70)}px;margin:0 auto;border-radius:${u * 6}px;box-shadow:0 0 0 ${u * 0.9}px #1d232d, 0 ${u * 4}px ${u * 12}px rgba(0,0,0,.6)"></body>`);
      await frame.evaluate(() => document.fonts.ready);
    await frame.waitForTimeout(150);
      await frame.screenshot({ path: `${dir}/${++n}-${name}.jpg`, type: "jpeg", quality: 90 });
    }
  }
  await frame.setViewportSize({ width: 1024, height: 500 });
  await frame.setContent(`${font}<body dir="${lang === "he" ? "rtl" : "ltr"}" style="margin:0;height:100vh;overflow:hidden;display:flex;align-items:center;gap:40px;padding:0 60px;box-sizing:border-box;${back}"><div style="flex:1"><b style="font-size:84px;letter-spacing:-.04em">RepUp</b><p style="margin:8px 0 0;font-size:34px;line-height:1.25;color:#c3ccd8">${escape(w.tagline)}</p></div><img src="data:image/png;base64,${raw.workout}" style="width:300px;margin-top:190px;border-radius:26px;box-shadow:0 0 0 5px #1d232d"></body>`);
  await frame.evaluate(() => document.fonts.ready);
  await frame.waitForTimeout(150);
  await frame.screenshot({ path: `store/google-play/${lang}/feature-graphic.png` });
  await context.close();
}));
await browser.close();
console.log("store pictures: done");
