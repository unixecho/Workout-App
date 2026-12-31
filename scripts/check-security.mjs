/**
 * Fails when a change would reopen a door. Builds the whole database from
 * supabase/migrations in memory (PGlite; no network, no live data), checks its
 * rules, then acts as an attacker against it, and scans the code for a few
 * mistakes that matter. Run: npm run test:security
 */
import { readdirSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const failures = [];
const expect = (ok, text) => { if (!ok) failures.push(text); };

/**
 * Twice: once with nothing granted by default, once like a Supabase project
 * that opens every new table and function to the browser by itself.
 */
for (const openByDefault of [false, true]) {
const db = await PGlite.create({ extensions: { pgcrypto } });
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create schema extensions;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, is_anonymous boolean default false, raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz, updated_at timestamptz default now());
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select auth.jwt() ->> 'role' $$;
  grant usage on schema auth to anon, authenticated, service_role;
  create publication supabase_realtime;
`);
if (openByDefault) await db.exec(["tables", "sequences", "functions"].map((what) => `alter default privileges in schema public grant all on ${what} to anon, authenticated, service_role;`).join("\n"));
for (const file of readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort()) {
  try { await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8")); } catch (e) { console.error(`migration ${file}: ${e.message}`); process.exit(1); }
}
const rows = async (q) => (await db.query(q)).rows;

// ── The rules ────────────────────────────────────────────────────────────
for (const r of await rows(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`)) expect(false, `table ${r.relname} has row security off`);
for (const r of await rows(`select proname from pg_proc where pronamespace = 'public'::regnamespace and prosecdef and not exists (select 1 from unnest(coalesce(proconfig, '{}')) c where c like 'search_path=%')`)) expect(false, `function ${r.proname} runs as owner without a fixed search_path`);
// Visitors may read the exercise library and the badge list, and nothing else.
const PUBLIC_READ = ["exercises", "badges"];
for (const r of await rows(`select table_name, privilege_type from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'`)) expect(r.privilege_type === "SELECT" && PUBLIC_READ.includes(r.table_name), `visitors have ${r.privilege_type} on ${r.table_name}`);
for (const r of await rows(`select p.oid::regprocedure::text as f from pg_proc p where pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')`)) expect(false, `visitors can call ${r.f}`);
// Written by the server only: nobody hands out their own streak or badge.
const SERVER_ONLY = ["streaks", "user_badges", "activity_events", "feed_entries", "rate_limits", "user_reports", "error_log", "push_subscriptions", "nudge_log", "exercises", "badges"];
for (const t of SERVER_ONLY) for (const p of ["INSERT", "UPDATE", "DELETE"]) expect(!(await rows(`select has_table_privilege('authenticated', 'public.${t}', '${p}') ok`))[0].ok, `members have ${p} on ${t}`);
for (const f of ["check_rate_limit", "purge_stale", "log_error", "verify_cron_secret", "nudge_tick"]) for (const r of await rows(`select has_function_privilege('authenticated', oid, 'execute') ok from pg_proc where proname = '${f}'`)) expect(!r.ok, `members can call ${f}`);

// ── The attacks ──────────────────────────────────────────────────────────
const [mallory, victim, guest] = (await rows(`insert into auth.users (email, is_anonymous) values ('m@x.test', false), ('v@x.test', false), (null, true) returning id`)).map((r) => r.id);
async function as(id, query, anon = false) {
  await db.exec("begin");
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(id ? { sub: id, role: "authenticated", is_anonymous: anon } : { role: "anon" })]);
    await db.exec(`set local role ${id ? "authenticated" : "anon"}`);
    const r = await db.query(query);
    return r.fields.length ? r.rows.length : (r.affectedRows ?? 0);
  } catch { return "refused"; } finally { await db.exec("rollback"); }
}
const blocked = async (name, id, query, anon) => { const got = await as(id, query, anon); expect(got === "refused" || got === 0, `ATTACK WORKS: ${name} (${got} rows)`); };
expect((await as(mallory, "select * from profiles")) === 1, "a member can't read their own profile (the attack checks below would prove nothing)");
expect((await as(mallory, "update profiles set display_name = 'M'")) === 1, "a member can't rename themselves");
const [a, b] = [mallory, victim].sort();
await blocked("read someone's profile", mallory, `select * from profiles where user_id = '${victim}'`);
await blocked("edit someone's profile", mallory, `update profiles set display_name = 'x' where user_id = '${victim}'`);
await blocked("become friends without consent", mallory, `insert into friendships (user_a, user_b) values ('${a}', '${b}')`);
await blocked("forge a streak", mallory, `update streaks set current_streak = 999`);
await blocked("award a badge", mallory, `insert into user_badges (user_id, badge_id) select '${mallory}', id from badges limit 1`);
await blocked("start a finished workout", mallory, `insert into workout_logs (user_id, status) values ('${mallory}', 'complete')`);
await blocked("plan in someone's name", mallory, `insert into plans (user_id) values ('${victim}')`);
await blocked("list everyone with a wildcard", mallory, `select * from search_profiles('%')`);
await blocked("send a request in someone's name", mallory, `insert into friend_requests (requester_id, addressee_id) values ('${victim}', '${mallory}')`);
await blocked("accept my own request", mallory, `insert into friend_requests (requester_id, addressee_id, status) values ('${mallory}', '${victim}', 'accepted')`);
await blocked("guest adds friends", guest, `insert into friend_requests (requester_id, addressee_id) values ('${guest}', '${victim}')`, true);
expect((await as(mallory, `insert into weigh_ins (user_id, weight_kg) values ('${mallory}', 70)`)) === 1, "a member can't log a weight");
await blocked("fill the database", mallory, `insert into weigh_ins (user_id, weight_kg) select '${mallory}', 70 from generate_series(1, 61)`);
await blocked("impossible age", mallory, `update profiles set age = -5`);
await blocked("giant name", mallory, `update profiles set display_name = repeat('x', 50000)`);
for (const { relname } of await rows(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'`)) if (!PUBLIC_READ.includes(relname)) await blocked(`visitor reads ${relname}`, null, `select * from ${relname}`);
// Signed in is not enough for the server's own tables.
for (const t of ["error_log", "rate_limits", "push_subscriptions", "nudge_log", "user_reports"]) await blocked(`member reads ${t}`, mallory, `select * from ${t}`);
await blocked("forge an error line", mallory, `select log_error('x', 'y')`);
// The error log: equal errors share a row and a flood stops at 300 rows.
await db.exec(`select log_error('a', 'same'); select log_error('a', 'same'); select log_error('flood', 'm' || i) from generate_series(1, 400) i`);
expect((await rows("select count from error_log where message = 'same'"))[0]?.count === 2, "equal errors don't share a row");
expect((await rows("select count(*)::int n from error_log"))[0].n === 300, "the error log has no limit");
await db.close();
}

// ── The code ─────────────────────────────────────────────────────────────
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" }).trim().split("\n");
for (const f of files) {
  expect(!/(^|\/)\.env($|\.(?!(local\.)?example$))|\.(keystore|jks|p12|p8|mobileprovision)$|google-services\.json$/.test(f), `${f} must not be in the repository`);
  if (!/\.(ts|tsx|mjs|js|json|ya?ml|md|sql|sh|html)$/.test(f) || f.startsWith("package-lock")) continue;
  let text; try { text = readFileSync(f, "utf8"); } catch { continue; }
  expect(!/sb_secret_[A-Za-z0-9_-]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|"private_key"\s*:/.test(text), `${f} holds a secret key`);
  for (const jwt of text.match(/eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/g) ?? []) expect(!Buffer.from(jwt.split(".")[1], "base64url").toString().includes("service_role"), `${f} holds a service key`);
  if (!f.startsWith("src/")) continue;
  const client = /^\s*["']use client["']/m.test(text);
  expect(!(client && /supabase\/admin|SERVICE_ROLE|CRON_SECRET|VAPID_PRIVATE/.test(text)), `${f} runs in the browser but touches a server secret`);
  expect(!/NEXT_PUBLIC_\w*(SECRET|SERVICE|PRIVATE)/.test(text), `${f} publishes a secret variable`);
  if (/dangerouslySetInnerHTML/.test(text)) expect(/dangerouslySetInnerHTML=\{\{ __html: JSON\.stringify\(\w+\)\.replace\(\/<\/g/.test(text), `${f} writes raw HTML`);
  // Every server action starts by finding out who is asking.
  if (/^\s*["']use server["']/m.test(text)) {
    const guard = "requireUser|requireMember|requireProfile|cookies\\(\\)";
    // A private helper that checks counts for the actions that go through it.
    const helpers = text.split(/^(?:export )?async function /m).slice(1).filter((p) => new RegExp(guard).test(p)).map((p) => `${p.match(/^\w+/)[0]}\\(`);
    for (const part of text.split(/^export async function /m).slice(1)) expect(new RegExp([guard, ...helpers.filter((h) => !part.startsWith(h.slice(0, -1)))].join("|")).test(part.split(/^async function /m)[0]), `${f}: action ${part.match(/^\w+/)[0]} never checks who is calling`);
  }
}

if (failures.length) { console.error(failures.map((f) => `✗ ${f}`).join("\n")); process.exit(1); }
console.log("security: ok");
