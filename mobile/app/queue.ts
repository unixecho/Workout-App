import { Preferences } from "@capacitor/preferences";
import { toast } from "@/components/glass/controls";
import { getDictionary } from "@/lib/i18n";
import { currentLocale } from "./locale";
import { ask, Offline, Refused, type Answer } from "./server";

/**
 * Things done without reception, sent in the same order once there is some.
 * Each can arrive twice without counting twice: a workout and a drink carry an
 * id made on the phone. Streaks, records and badges are still the server's.
 */
export interface Job { name: string; args: unknown[]; tries?: number }
const KEY = "repup-queue";
let jobs: Job[] = [];
/** A workout's id made here → the one the server already had for it. */
let ids: Record<string, string> = {};
let running: Promise<boolean> | null = null;

const save = () => Preferences.set({ key: KEY, value: JSON.stringify({ jobs, ids }) });
export async function openQueue() {
  try {
    const saved = JSON.parse((await Preferences.get({ key: KEY })).value ?? "null") as { jobs: Job[]; ids: Record<string, string> } | null;
    if (saved) ({ jobs, ids } = saved);
  } catch { /* unreadable: start empty */ }
}
export async function clearQueue() { jobs = []; ids = {}; await Preferences.remove({ key: KEY }); }
export const pending = () => jobs.length;
export const waitingWorkout = () => jobs.some((j) => j.name === "completeWorkout");
export async function add(job: Job) { jobs = [...jobs, job]; await save(); }
/** Takes back something that was never sent. */
export async function takeBack(match: (job: Job) => boolean): Promise<Job | null> {
  if (running) await running;
  const at = jobs.findLastIndex(match);
  if (at < 0) return null;
  const [job] = jobs.slice(at, at + 1);
  jobs = jobs.filter((_, i) => i !== at);
  await save();
  return job;
}

export async function send(job: Job): Promise<Answer> {
  const args = job.args.map((a) => (typeof a === "string" ? (ids[a] ?? a) : a));
  const answer = await ask<Answer>("action", { name: job.name, args });
  const wanted = job.name === "ensureWorkoutLog" ? (job.args[1] as { id: string }).id : null;
  if (wanted && typeof answer.value === "string" && answer.value !== wanted) { ids = { ...ids, [wanted]: answer.value }; await save(); }
  return answer;
}

/** True when nothing is left waiting. */
export function flush(): Promise<boolean> {
  return (running ??= (async () => {
    let lost = false;
    while (jobs.length) {
      const job = jobs[0];
      try { await send(job); } catch (error) {
        if (error instanceof Offline) return false;
        const code = error instanceof Refused ? error.code : "failed";
        if (code === "signed_out" || code === "slow_down") return false;
        job.tries = (job.tries ?? 0) + 1;
        if (code === "failed" && job.tries < 5) { await save(); return false; }
        console.warn("[queue] dropped", job.name, code);
        lost = true;
      }
      jobs = jobs.filter((j) => j !== job);
      await save();
    }
    if (lost) toast(getDictionary(currentLocale()).common.failed, "bad");
    return true;
  })().finally(() => { running = null; }));
}
