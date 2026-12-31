/**
 * For the owner, once: connects the live site to its database.
 *   node scripts/connect-live.mjs
 * Takes the keys from the Supabase tool you are signed in to, makes the key
 * pair for reminders, and stores all of it in Vercel's repup project as
 * secrets, then redeploys. Never prints or saves a key. --dry sends nothing.
 */
import { spawnSync } from "node:child_process";
import * as webpush from "web-push";

const REF = "tnrtegvwcbdrqeawzdvl", SITE = "https://workout-app-jade-theta.vercel.app", TEAM = "unixechos-projects", PROJECT = "repup";
const dry = process.argv.includes("--dry");
const stop = (why) => { console.error(`\nStopped: ${why}`); process.exit(1); };
// One fixed command line: nothing secret is ever part of it.
const run = (line, options = {}) => spawnSync(line, { shell: true, encoding: "utf8", ...options });
const vercel = (line, input) => run(`npx -y vercel@69.12.0 ${line} --scope ${TEAM}`, { input: input ?? "" });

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
if (run("npx -y vercel@69.12.0 whoami", { input: "" }).status !== 0 && run("npx -y vercel@69.12.0 login", { stdio: "inherit" }).status !== 0) stop("not signed in to Vercel");
let existing;
try { existing = JSON.parse(vercel(`api /v9/projects/${PROJECT}/env --raw`).stdout).envs.map((e) => e.key); } catch { stop(`this Vercel account has no project ${PROJECT}`); }

console.log("3/4  Storing the settings…");
// New reminder keys would silence everyone who already said yes to reminders.
const keep = existing.includes("VAPID_PRIVATE_KEY") ? /VAPID/ : /^$/;
const body = Object.entries(values).filter(([key]) => !keep.test(key)).map(([key, value]) => ({ key, value, type: "sensitive", target: ["production", "preview"] }));
const saved = vercel(`api "/v10/projects/${PROJECT}/env?upsert=true" -X POST --input - --raw`, JSON.stringify(body));
let result; try { result = JSON.parse(saved.stdout); } catch { stop("Vercel gave no answer"); }
if (saved.status !== 0 || result.error || result.failed?.length) stop(`Vercel refused: ${result.error?.code ?? result.failed?.map((f) => f.error?.code).join(", ")}`);
console.log(`     Stored: ${body.map((b) => b.key).join(", ")}`);

console.log("4/4  Publishing the site again (about a minute)…");
if (vercel(`redeploy ${SITE} --no-wait`).status !== 0) console.log("     Could not start it. In Vercel: Deployments → the newest → Redeploy.");
console.log("\nDone. You can close this window.");
