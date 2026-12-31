/**
 * One GitHub issue is the alarm. Each group of checks reports what it found:
 *   node scripts/alarm.mjs <group> <file with a JSON list of failed checks>
 * Something fails → the issue opens (or its list is updated). Every group is
 * fine again → it closes itself. ALARM_LABEL gives a rehearsal its own issue.
 * The repository is public: only the names of checks are written.
 */
import { existsSync, readFileSync } from "node:fs";

/** The list of every group after this report. A missing file means the checks themselves broke. */
export function merge(body, group, failed) {
  const state = JSON.parse(/<!-- state (.*?) -->/.exec(body ?? "")?.[1] ?? "{}");
  if (failed.length) state[group] = failed; else delete state[group];
  return state;
}
const safe = (name) => String(name).replace(/[^\w ,.:'()-]/g, "").slice(0, 80);
export function describe(state, run) {
  const list = Object.entries(state).map(([g, names]) => `**${g}**\n${names.map((n) => `- ${n}`).join("\n")}`).join("\n\n");
  return `Failed twice in a row:\n\n${list}\n\n[Latest run](${run}). This issue closes by itself when everything is fine again.\n\n<!-- state ${JSON.stringify(state)} -->`;
}

async function main([group, file]) {
  const { GITHUB_TOKEN, GITHUB_REPOSITORY: repo, GITHUB_RUN_ID, GITHUB_SERVER_URL } = process.env;
  const label = process.env.ALARM_LABEL || "alarm";
  const failed = (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : ["the checks could not run"]).map(safe);
  const api = async (method, path, body) => {
    const r = await fetch(`https://api.github.com/repos/${repo}${path}`, { method, headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: "application/vnd.github+json", "content-type": "application/json" }, body: body && JSON.stringify(body) });
    if (!r.ok) throw new Error(`${method} ${path}: ${r.status}`);
    return r.json();
  };
  const run = `${GITHUB_SERVER_URL}/${repo}/actions/runs/${GITHUB_RUN_ID}`;
  // Only our own issue counts: anyone can open one here, but not as the bot.
  const open = (await api("GET", `/issues?state=open&labels=${encodeURIComponent(label)}&creator=${encodeURIComponent("github-actions[bot]")}`)).filter((i) => !i.pull_request).at(-1);
  const state = merge(open?.body, group, failed);
  if (!Object.keys(state).length) {
    if (!open) return console.log("alarm: quiet");
    await api("POST", `/issues/${open.number}/comments`, { body: `Everything is fine again. [Run](${run})` });
    await api("PATCH", `/issues/${open.number}`, { state: "closed", state_reason: "completed" });
    return console.log(`alarm: closed ${open.number}`);
  }
  const title = label === "alarm" ? "RepUp: something is broken" : "Rehearsal: this alarm is a test";
  if (open) { await api("PATCH", `/issues/${open.number}`, { title, body: describe(state, run) }); return console.log(`alarm: updated ${open.number}`); }
  const made = await api("POST", "/issues", { title, body: describe(state, run), labels: [label], assignees: [repo.split("/")[0]] });
  console.log(`alarm: opened ${made.number}`);
}
if (process.argv[1]?.endsWith("alarm.mjs")) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
