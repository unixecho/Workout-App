/**
 * For the owner, once: connects the live site to its database.
 *   node scripts/connect-live.mjs
 * Takes the keys from the Supabase tool you are signed in to, makes the key
 * pair for reminders, and stores all of it in Vercel's repup project (the
 * secret ones as secrets), then redeploys. Never prints or saves a key. --dry sends nothing.
 */
import { spawn, spawnSync } from "node:child_process";
import * as webpush from "web-push";

const REF = "tnrtegvwcbdrqeawzdvl", SITE = "https://workout-app-jade-theta.vercel.app", TEAM = "unixechos-projects", PROJECT = "repup";
const dry = process.argv.includes("--dry");
const stop = (why) => { console.error(`\nStopped: ${why}`); process.exit(1); };
// One fixed command line: nothing secret is ever part of it.
const run = (line, options = {}) => spawnSync(line, { shell: true, encoding: "utf8", ...options });
const vercel = (line, input) => run(`npx -y vercel@59.4.0 ${line} --scope ${TEAM}`, { input: input ?? "" });

console.log("1/4  Reading the database keys…");
const answer = run(`supabase projects api-keys --project-ref ${REF} --reveal -o json`, { input: "" });
let keys;
try { const list = JSON.parse(answer.stdout); keys = Array.isArray(list) ? list : list.keys; } catch { stop("the Supabase tool gave no keys. Run: supabase login"); }
const pick = (type, start) => { const k = keys.find((x) => x.type === type)?.api_key ?? ""; return k.startsWith(start) && !/[·•*…]/.test(k) ? k : stop(`no complete ${type} key`); };
const publicKey = pick("publishable", "sb_publishable_"), secretKey = pick("secret", "sb_secret_");
const [visitor, server] = await Promise.all([[publicKey, "exercises"], [secretKey, "profiles"]].map(([apikey, table]) => fetch(`https://${REF}.supabase.co/rest/v1/${table}?select=*&limit=1`, { headers: { apikey } }).then((r) => r.status)));
if (visitor !== 200 || server !== 200) stop(`the database refused the keys (${visitor}, ${server})`);
const vapid = webpush.generateVAPIDKeys();
const values = {
  NEXT_PUBLIC_SUPABASE_URL: `https://${REF}.supabase.co`, NEXT_PUBLIC_SUPABASE_ANON_KEY: publicKey, SUPABASE_SERVICE_ROLE_KEY: secretKey, NEXT_PUBLIC_SITE_URL: SITE,
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey, VAPID_SUBJECT: SITE,
};
console.log("     Both keys work.");
if (dry) { console.log(`Dry run: would store ${Object.keys(values).join(", ")}`); process.exit(0); }

console.log("2/4  Signing in to Vercel (a browser page may open: approve it)…");
if (run("npx -y vercel@59.4.0 whoami", { input: "" }).status !== 0 && run("npx -y vercel@59.4.0 login", { stdio: "inherit" }).status !== 0) stop("not signed in to Vercel");
let existing;
try { existing = JSON.parse(vercel(`api /v9/projects/${PROJECT}/env --raw`).stdout).envs; } catch { stop(`this Vercel account has no project ${PROJECT}`); }

console.log("3/4  Storing the settings…");
// New reminder keys would silence everyone who already said yes to reminders.
const has = (key, target) => existing.some((e) => e.key === key && (!target || e.target.includes(target)));
const keep = has("VAPID_PRIVATE_KEY") && has("NEXT_PUBLIC_VAPID_PUBLIC_KEY") ? /VAPID/ : /^$/;
const store = (line, value) => new Promise((done) => {
  const p = spawn(`npx -y vercel@59.4.0 env ${line} --yes --project ${PROJECT} --scope ${TEAM}`, { shell: true });
  let said = "";
  p.stdout.on("data", (d) => (said += d)); p.stderr.on("data", (d) => (said += d));
  p.on("close", (code) => done(code === 0 ? "" : said.replaceAll(value, "***").trim().slice(-300)));
  p.stdin.end(value);
});
// Vercel refuses to call a value secret when every visitor's browser gets it.
const save = async ([key, value]) => {
  const open = key.startsWith("NEXT_PUBLIC_");
  let why = "";
  for (const target of ["production", "preview"]) {
    if (has(key, target) && !open) why ||= await store(`update ${key} ${target} --sensitive`, value);
    else why ||= await store(`add ${key} ${target} ${open ? "--force --visibility config --no-sensitive" : "--sensitive"}`, value);
  }
  return [key, why];
};
const wanted = Object.entries(values).filter(([key]) => !keep.test(key));
const results = await Promise.all(wanted.map(save));
const failed = results.filter(([, why]) => why);
console.log(`     Stored: ${results.filter(([, why]) => !why).map(([key]) => key).join(", ") || "nothing"}`);
if (failed.length) stop(`Vercel refused ${failed.map(([key, why]) => `${key}: ${why}`).join("\n")}`);

console.log("4/4  Publishing the site again (about a minute)…");
if (vercel(`redeploy ${SITE} --no-wait`).status !== 0) console.log("     Could not start it. In Vercel: Deployments → the newest → Redeploy.");
console.log("\nDone. You can close this window.");
