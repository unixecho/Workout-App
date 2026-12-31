import type { ComponentProps } from "react";
import type { WorkoutResult } from "@/app/workout/[dayId]/actions";
import type { FuelScreen } from "@/components/fuel/FuelScreen";
import type { PlanScreen } from "@/components/plan/PlanScreen";
import type { TodayScreen } from "@/components/today/TodayScreen";
import type { SetEntry, WorkoutPlayer } from "@/components/workout/WorkoutPlayer";
import { getDictionary } from "@/lib/i18n";
import { currentLocale } from "./locale";
import { add, flush, pending, send, takeBack, type Job } from "./queue";
import { navigate } from "./router";
import { Offline, Refused } from "./server";
import { forget, localDate, patch, read, refresh, saveForLater, type Props } from "./store";

type Today = ComponentProps<typeof TodayScreen>;
type Workout = ComponentProps<typeof WorkoutPlayer>;
type Fuel = ComponentProps<typeof FuelScreen>;
type Plan = ComponentProps<typeof PlanScreen>;
const edit = <T,>(change: (props: T) => T) => (props: Props) => change(props as unknown as T) as unknown as Props;

/** The workout being trained, so a finish without reception can still be summed up. */
interface OpenWorkout { log: string; day: string; startedAt: string; sets: Record<string, (SetEntry | number)[]> }
const OPEN = "repup:open";
const openWorkout = () => { try { return JSON.parse(localStorage.getItem(OPEN) ?? "null") as OpenWorkout | null; } catch { return null; } };
const keepOpen = (w: OpenWorkout | null) => { if (w) localStorage.setItem(OPEN, JSON.stringify(w)); else localStorage.removeItem(OPEN); };

function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  const hex = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

/** What may wait for reception, and what it needs to arrive safely later. */
const CAN_WAIT: Record<string, (args: unknown[]) => unknown[]> = {
  ensureWorkoutLog: ([day]) => [day, { id: newId(), startedAt: new Date().toISOString() }],
  setExerciseLogged: (args) => args,
  completeWorkout: ([log]) => [log, new Date().toISOString()],
  rateWorkout: (args) => args,
  logFuel: ([item, amount]) => [item, amount, { id: newId(), at: new Date().toISOString() }],
  undoFuel: (args) => args,
};
const WORKOUT = new Set(["ensureWorkoutLog", "setExerciseLogged", "completeWorkout", "rateWorkout"]);
/** Nothing the coming week depends on. */
const SMALL = new Set(["ensureWorkoutLog", "setExerciseLogged", "rateWorkout", "logFuel", "undoFuel", "toggleFistBump", "updateNotificationPref", "reportUser"]);

/** Every server action of the website arrives here (mobile/vite.config.ts). */
export async function call(name: string, given: unknown[]): Promise<unknown> {
  const late = CAN_WAIT[name];
  const job: Job = { name, args: late ? late(given) : given };
  try {
    if (pending() && !(await flush())) throw new Offline();
    const { value, redirect } = await send(job);
    if (WORKOUT.has(name)) remember(job, value);
    if (!SMALL.has(name)) saveForLater();
    if (redirect) {
      if (redirect === "/") await forget();
      navigate(redirect);
    } else if (!WORKOUT.has(name)) await Promise.race([refresh(), new Promise((done) => setTimeout(done, 4_000))]); // like the website, the screen is right when the button lets go
    return value ?? undefined;
  } catch (error) {
    if (error instanceof Refused && error.code === "signed_out") navigate("/onboarding", { replace: true });
    if (!(error instanceof Offline) || !late) throw error;
  }
  return offline(job);
}

async function offline(job: Job): Promise<unknown> {
  const { name, args } = job;
  if (name === "undoFuel") {
    const sent = await takeBack((j) => j.name === "logFuel" && j.args[0] === args[0]);
    const step = (read("/fuel")?.props as Fuel | undefined)?.items.find((i) => i.id === args[0])?.step ?? 0;
    drink(args[0] as string, -(sent ? (sent.args[1] as number) : step));
    if (!sent) await add(job);
    return;
  }
  await add(job);
  if (name === "logFuel") return drink(args[0] as string, args[1] as number);
  if (name === "ensureWorkoutLog") { const { id } = args[1] as { id: string }; remember(job, id); return id; }
  if (name === "completeWorkout") { const result = sumUp(args[0] as string); remember(job, result); return result; }
  remember(job, undefined);
}

function drink(item: string, amount: number) {
  const more = (n: number) => Math.max(0, Math.round((n + amount) * 100) / 100);
  patch((p) => p === `/today@${localDate()}`, edit<Today>((t) => ({ ...t, fuel: t.fuel.map((f) => (f.id === item ? { ...f, total: more(f.total) } : f)) })));
  patch((p) => p === "/fuel", edit<Fuel>((f) => ({ ...f, items: f.items.map((i) => (i.id === item ? { ...i, total: more(i.total) } : i)), history: { ...f.history, [item]: (f.history[item] ?? []).map((n, i, all) => (i === all.length - 1 ? more(n) : n)) } })));
}

function sumUp(log: string): WorkoutResult {
  const w = openWorkout();
  const sets = w?.log === log ? Object.values(w.sets).flat().map((s) => (typeof s === "number" ? { reps: s } : s)) : [];
  const minutes = w ? Math.min(240, Math.max(1, Math.round((Date.now() - Date.parse(w.startedAt)) / 60_000))) : 1;
  return { newBadges: [], records: [], streak: 0, frozeDays: 0, minutes, late: true, reps: sets.reduce((n, s) => n + ((s as SetEntry).reps ?? 0), 0), volumeKg: Math.round(sets.reduce((n, s) => n + ((s as SetEntry).weight ?? 0) * ((s as SetEntry).reps ?? 0), 0)) };
}

/** Keeps the saved screens true to what was just trained. */
function remember({ name, args }: Job, value: unknown) {
  const today = `/today@${localDate()}`;
  if (name === "ensureWorkoutLog") {
    const [day, trained] = args as [string, { startedAt: string }];
    const log = value as string;
    const before = openWorkout();
    keepOpen(before?.log === log ? before : { log, day, startedAt: trained.startedAt, sets: {} });
    patch((p) => p === `/workout/${day}`, edit<Workout>((w) => ({ ...w, existingLogId: log })));
    patch((p) => p === today, edit<Today>((t) => (t.day?.id === day ? { ...t, state: "open" } : t)));
  }
  const w = openWorkout();
  if (!w || w.log !== args[0]) return;
  if (name === "setExerciseLogged") {
    const [, exercise, done, sets] = args as [string, string, boolean, SetEntry[]];
    const next = { ...w.sets };
    if (done) next[exercise] = sets; else delete next[exercise];
    keepOpen({ ...w, sets: next });
    patch((p) => p === `/workout/${w.day}`, edit<Workout>((x) => ({ ...x, exercises: x.exercises.map((e) => (e.exerciseId === exercise ? { ...e, done } : e)) })));
    const left = (read(`/workout/${w.day}`)?.props as Workout | undefined)?.exercises.filter((e) => !e.isOptional) ?? [];
    patch((p) => p === today, edit<Today>((t) => (t.day?.id === w.day ? { ...t, exercisesDone: left.filter((e) => e.done).length } : t)));
  }
  if (name === "completeWorkout") {
    const result = value as WorkoutResult;
    keepOpen(null);
    const d = getDictionary(currentLocale());
    patch((p) => p === `/workout/${w.day}`, edit<Workout>((x) => ({ ...x, existingLogId: null, exercises: x.exercises.map((e) => ({ ...e, done: false })) })));
    patch((p) => p === "/plan", edit<Plan>((x) => ({ ...x, completedDayIds: [...x.completedDayIds, w.day], completedDates: [...new Set([...x.completedDates, localDate()])] })));
    patch((p) => p === today, edit<Today>((t) => ({
      ...t, extra: null, offer: null, hasTrained: true, reminders: t.reminders.filter((r) => r.kind === "fuel"),
      coach: { kind: "done", title: d.player.workoutComplete, body: result.late ? d.offline.workoutSaved : t.coach.body },
      weekTiles: t.weekTiles.map((x, i) => (i === [t.day, t.extra].find((d) => d?.id === w.day)?.day_of_week ? "completed" as const : x)),
      ...(t.day?.id === w.day && { state: "done" as const, minutes: result.minutes }),
    })));
  }
}
