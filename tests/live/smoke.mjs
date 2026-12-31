/**
 * Is the live site fine? Looks only: signs nobody in and writes nothing.
 *   npm run test:live            BASE_URL=… for another site
 * A check that fails is tried once more after a pause (RETRY_WAIT, seconds).
 * RESULT=file keeps the names of what failed, for scripts/alarm.mjs. The
 * repository is public: names and status codes only, never a page or a key.
 */
import { writeFileSync } from "node:fs";

const BASE = (process.env.BASE_URL || "https://workout-app-jade-theta.vercel.app").replace(/\/$/, "");
const WAIT = Number(process.env.RETRY_WAIT ?? 30) * 1000;
const get = (path, headers = {}, init = {}) => fetch(BASE + path, { redirect: "manual", signal: AbortSignal.timeout(15_000), headers, ...init });
const must = (ok, why) => { if (!ok) throw new Error(why); };
const page = async (path, lang) => {
  const r = await get(path, { "accept-language": lang === "he" ? "he-IL,he" : "en-US,en", accept: "text/html" });
  must(r.status === 200, `status ${r.status}`);
  const text = await r.text();
  must(text.includes(`lang="${lang}"`) && text.includes(`dir="${lang === "he" ? "rtl" : "ltr"}"`), "wrong language");
  return { r, text };
};
let health = null, config = null;
const healthy = async () => (health ??= await get("/api/health").then((r) => r.json()));
const configured = async () => (config ??= await get("/api/app/config").then((r) => r.json()));
const database = async (path, init = {}) => {
  const { supabaseUrl, supabaseKey } = await configured();
  must(/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(supabaseUrl) || BASE.startsWith("http://127.0.0.1"), "no database address");
  return fetch(supabaseUrl + path, { signal: AbortSignal.timeout(15_000), ...init, headers: { apikey: supabaseKey, "content-type": "application/json", ...init.headers } });
};
const part = (name) => async () => must((await healthy()).checks?.[name] === true, "no");

const CHECKS = {
  "server settings": part("settings"),
  "database: exercise library": part("library"),
  "database: server access and newest migration": part("server"),
  "guests can start": part("guests"),
  "newest version is live": async () => { const want = process.env.EXPECT_RELEASE?.slice(0, 7); if (want) must((await healthy()).release === want, "another version"); },
  "front page, English": () => page("/", "en"),
  "front page, Hebrew": () => page("/", "he"),
  "set-up, English": () => page("/onboarding", "en"),
  "set-up, Hebrew": () => page("/onboarding", "he"),
  "library, English": async () => must((await page("/library", "en")).text.includes("/library/push-up"), "no exercises"),
  "library, Hebrew": async () => must((await page("/library", "he")).text.includes("/library/push-up"), "no exercises"),
  "exercise page": () => page("/library/push-up", "en"),
  "legal pages": async () => { for (const p of ["privacy", "terms", "delete-account"]) await page(`/legal/${p}`, "en"); },
  "phone app: library": async () => must((await get("/api/app/screen?path=/library").then((r) => r.json())).props?.items?.length >= 100, "no exercises"),
  "phone app: allowed to call": async () => must((await get("/api/app/config", { origin: "https://localhost" })).headers.get("access-control-allow-origin") === "https://localhost", "refused"),
  "security: browser rules": async () => {
    const { r } = await page("/", "en"), h = (n) => r.headers.get(n) ?? "";
    must(/script-src 'self' 'nonce-/.test(h("content-security-policy")) && !/script-src[^;]*unsafe/.test(h("content-security-policy")), "script policy");
    must(h("x-frame-options") === "DENY" && h("x-content-type-options") === "nosniff" && h("strict-transport-security"), "headers");
  },
  "security: private pages need a sign-in": async () => { for (const p of ["/today", "/profile", "/api/me/export"]) must([302, 303, 307, 401].includes((await get(p)).status), "open"); },
  "security: other sites are refused": async () => {
    must(!(await get("/api/app/config", { origin: "https://evil.example" })).headers.get("access-control-allow-origin"), "phone door");
    must((await get("/api/push/subscribe", { origin: "https://evil.example" }, { method: "POST", body: "{}" })).status === 403, "write");
  },
  "security: timer needs its password": async () => must((await get("/api/cron/nudges", {}, { method: "POST" })).status === 401, "open"),
  "security: visitors can't read people": async () => {
    for (const t of ["profiles", "workout_logs", "weigh_ins", "friendships", "error_log", "push_subscriptions"]) {
      const r = await database(`/rest/v1/${t}?select=*&limit=1`);
      must([401, 403, 404].includes(r.status), `${t}: ${r.status}`);
    }
  },
  "security: visitors can't run server functions": async () => {
    for (const f of ["purge_stale", "log_error", "check_rate_limit", "nudge_tick"]) must([401, 403, 404].includes((await database(`/rest/v1/rpc/${f}`, { method: "POST", body: "{}" })).status), f);
  },
};

async function round(names) {
  health = config = null;
  const results = await Promise.all(names.map(async (name) => {
    try { await CHECKS[name](); return null; } catch (e) { return [name, e.name === "TimeoutError" ? "no answer" : e instanceof TypeError || e instanceof SyntaxError ? "bad answer" : e.message]; }
  }));
  return results.filter(Boolean);
}
let failed = await round(Object.keys(CHECKS));
if (failed.length) {
  console.log(`first try: ${failed.map(([n, why]) => `${n} (${why})`).join(", ")}\ntrying again…`);
  await new Promise((r) => setTimeout(r, WAIT));
  failed = await round(failed.map(([n]) => n));
}
if (process.env.RESULT) writeFileSync(process.env.RESULT, JSON.stringify(failed.map(([n]) => n)));
for (const [n, why] of failed) console.log(`✗ ${n}: ${why}`);
console.log(failed.length ? `live: ${failed.length} of ${Object.keys(CHECKS).length} failed` : `live: ok (${Object.keys(CHECKS).length} checks)`);
process.exit(failed.length ? 1 : 0);
