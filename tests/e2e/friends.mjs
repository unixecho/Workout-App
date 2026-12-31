/**
 * Two members, two phones: search → request → accept → feed → fist bump →
 * poke → block. Only against the throwaway local Supabase (qa/stack.sh up).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require("playwright"); } catch { playwright = require("/opt/node22/lib/node_modules/playwright"); }
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const env = Object.fromEntries(readFileSync("/tmp/repup-stack/env", "utf8").trim().split("\n").map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
assert.ok(URL_.startsWith("http://127.0.0.1"), "local stack only");
const call = async (path, body, method = "POST", key = env.SUPABASE_SERVICE_ROLE_KEY) => {
  const r = await fetch(URL_ + path, { method, headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json", prefer: "return=representation" }, body: body && JSON.stringify(body) });
  const text = await r.text();
  assert.ok(r.ok, `${path}: ${text}`);
  return text ? JSON.parse(text) : null;
};
const browser = await playwright.chromium.launch();
const tag = Date.now().toString(36);
const problems = [];
async function member(name) {
  const handle = `${name.toLowerCase()}_${tag}`;
  const session = await call("/auth/v1/signup", { email: `${handle}@example.test`, password: `pw-${tag}-12345` }, "POST", env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const id = session.user.id;
  await call(`/rest/v1/profiles?user_id=eq.${id}`, { handle, display_name: name, goal: "build_muscle", equipment: "none", weekday_availability: [0, 2, 4], days_per_week: 3 }, "PATCH");
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-US", timezoneId: "Asia/Jerusalem", reducedMotion: "reduce", serviceWorkers: "block" });
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  const parts = value.match(/.{1,3000}/g);
  await context.addCookies(parts.map((v, i) => ({ name: `sb-127-auth-token${parts.length > 1 ? `.${i}` : ""}`, value: v, url: BASE })));
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (e) => problems.push(`${name}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/realtime|WebSocket/i.test(m.text())) problems.push(`${name}: ${m.text().slice(0, 300)}`); });
  return { id, handle, name, page };
}
const open = async (m, segment) => {
  await m.page.goto(`${BASE}/friends`);
  if (segment) await m.page.getByRole("tab", { name: segment }).or(m.page.getByRole("radio", { name: segment })).or(m.page.getByRole("button", { name: segment })).first().click();
};
try {
  const [ann, ben] = [await member("Ann"), await member("Ben")];
  const step = async (name, fn) => { try { await fn(); console.log(`  ok  ${name}`); } catch (e) { if (process.env.SHOTS) for (const m of [ann, ben]) await m.page.screenshot({ path: `${process.env.SHOTS}/friends-${m.name}.png` }); throw new Error(`${name}: ${e.message.slice(0, 500)}`); } };
  const btn = (m, name) => m.page.getByRole("button", { name }).first();
  await step("Ann finds Ben by handle and asks", async () => {
    await open(ann);
    await btn(ann, "Add friend").click();
    await ann.page.getByRole("dialog").locator("input").fill(ben.handle);
    await ann.page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).click();
    await ann.page.waitForTimeout(700);
  });
  await step("Ben accepts", async () => { await open(ben, /Friends/); await btn(ben, "Accept").click(); await ben.page.waitForTimeout(700); await open(ben, /Friends/); await ben.page.getByText(ann.handle).first().waitFor(); });
  await step("Ben sees Ann's workout and bumps it", async () => {
    await call("/rest/v1/activity_events", { user_id: ann.id, type: "session_completed", payload: { title: "Push Day", session_title: "Push Day" }, visible_to_friends: true });
    await open(ben);
    await btn(ben, /fist bump|bump/i).click();
    await ben.page.waitForTimeout(700);
    assert.equal((await call(`/rest/v1/fist_bumps?from_user_id=eq.${ben.id}`, undefined, "GET")).length, 1);
  });
  await step("Ann pokes Ben, Ben sees it", async () => {
    await open(ann, /Friends/); await ann.page.getByRole("button", { name: /Ben/ }).first().click(); await ann.page.waitForTimeout(700);
    await open(ben); await ben.page.getByText(/Ann/).first().waitFor();
    assert.equal((await call(`/rest/v1/activity_events?type=eq.poke&user_id=eq.${ann.id}`, undefined, "GET")).length, 1);
  });
  await step("Ben blocks Ann: gone, and she can't find him", async () => {
    await open(ben, /Friends/); await btn(ben, "Options for Ann").or(btn(ben, /options.*Ann|Ann.*options/i)).first().click();
    await ben.page.getByRole("dialog").getByRole("button", { name: /^Block/ }).click();
    await ben.page.getByRole("dialog").getByRole("button", { name: "Block", exact: true }).click();
    await ben.page.waitForTimeout(700);
    assert.equal((await call(`/rest/v1/friendships?or=(user_a.eq.${ann.id},user_b.eq.${ann.id})`, undefined, "GET")).length, 0);
    await open(ann); await btn(ann, "Add friend").click(); await ann.page.getByRole("dialog").locator("input").fill(ben.handle); await ann.page.waitForTimeout(1200);
    assert.equal(await ann.page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).count(), 0);
  });
} catch (e) { problems.push(e.message); }
await browser.close();
console.log(problems.length ? `friends: ${problems.length} problems\n  ${[...new Set(problems)].join("\n  ")}` : "friends: ok");
process.exit(problems.length ? 1 : 0);
