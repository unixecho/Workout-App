import { canDo, equipmentAllows } from "./gear";
import type { Equipment, Goal } from "./generate";
import { mainCount, type Level } from "./level";

export { equipmentAllows };

/** Row shape of the `exercises` table (the fields selection cares about). */
export interface ExerciseRow {
  id: string;
  slug: string;
  name: string;
  muscle_groups: string[];
  equipment: Equipment;
  difficulty: number;
  adaptations: Record<string, { note: string; avoid: boolean }>;
}

export interface SessionExerciseInsert {
  exercise_id: string;
  order_index: number;
  is_warmup: boolean;
  is_cooldown: boolean;
  is_optional: boolean;
  dose_type: "reps" | "time";
  sets: number;
  reps_min: number | null;
  reps_max: number | null;
  seconds: number | null;
  rest_seconds: number;
}

// Exercises tracked by time rather than reps (dose_type = 'time').
export const TIMED_SLUGS = new Set([
  "plank", "bird-dog", "superman-hold", "dead-bug",
  "jumping-jacks", "mountain-climbers", "treadmill-intervals", "light-march",
  "arm-circles", "cat-cow", "hip-circles", "childs-pose",
  "treadmill-walk", "bike-easy", "jump-rope", "high-knees",
  "wall-sit", "side-plank",
  "rower-easy", "elliptical-easy", "leg-swings", "torso-twists",
  "shoulder-rolls", "butt-kicks", "dead-hang",
]);

/**
 * What a trainer gives someone on their first day: guided machines and moves
 * that forgive mistakes. Order is preference.
 */
const STARTERS = [
  "leg-press", "chest-press-machine", "seated-row-machine", "lat-pulldown", "shoulder-press-machine", "lying-leg-curl", "goblet-squat",
  "db-row", "band-row", "db-lateral-raise", "band-pull-apart", "step-up", "squat-bodyweight", "incline-push-up", "doorway-row", "glute-bridge",
  "dead-bug", "plank", "bird-dog", "reverse-lunge", "calf-raise", "jumping-jacks",
];

// Cardio warm-up first (raises heart rate), best-equipped option wins.
const CARDIO_WARMUP_SLUGS = [
  "treadmill-walk", "rower-easy", "bike-easy", "elliptical-easy",
  "jump-rope", "high-knees", "butt-kicks", "jumping-jacks", "light-march",
];
const COOLDOWN_SLUGS = ["childs-pose", "cat-cow", "hip-circles"];

// Mobility warm-up slot: prefer a drill that matches the day's focus —
// pull days start hanging from the bar (park/gym), upper days open the
// shoulders, lower days swing the hips.
const UPPER_MUSCLES = ["Chest", "Back", "Delts", "Biceps", "Triceps", "Arms"];
const LOWER_MUSCLES = ["Quads", "Glutes", "Hamstrings", "Calves", "Hip"];

function mobilityWarmupOrder(focusMuscles: string[]): string[] {
  if (focusMuscles.includes("Back")) {
    return ["dead-hang", "arm-circles", "shoulder-rolls", "torso-twists", "cat-cow", "light-march"];
  }
  if (focusMuscles.some((m) => UPPER_MUSCLES.includes(m))) {
    return ["arm-circles", "shoulder-rolls", "torso-twists", "cat-cow", "light-march"];
  }
  if (focusMuscles.some((m) => LOWER_MUSCLES.includes(m))) {
    return ["leg-swings", "hip-circles", "torso-twists", "cat-cow", "light-march"];
  }
  return ["torso-twists", "arm-circles", "leg-swings", "hip-circles", "cat-cow", "light-march"];
}

/** True when this exercise must not be given to a user with these limitations. */
export function conflictsHard(ex: ExerciseRow, limitations: string[]): boolean {
  return limitations.some((tag) => ex.adaptations?.[tag.toLowerCase()]?.avoid === true);
}

/** The adaptation note to surface (amber block) for this user, if any. */
export function adaptationNote(ex: ExerciseRow, limitations: string[]): string | null {
  for (const tag of limitations) {
    const a = ex.adaptations?.[tag.toLowerCase()];
    if (a && !a.avoid) return a.note;
  }
  return null;
}

type Dose = Pick<SessionExerciseInsert, "dose_type" | "sets" | "reps_min" | "reps_max" | "seconds" | "rest_seconds">;
function doseFor(ex: ExerciseRow, goal: Goal, level: Level): Dose {
  const full = fullDose(ex, goal);
  if (level === "regular") return full;
  if (full.dose_type === "time") return { ...full, sets: 2, seconds: level === "new" ? Math.round((full.seconds ?? 30) * 0.7) : full.seconds };
  // New: one rep range for everything, light enough to learn the move.
  if (level === "new") return { ...full, sets: 2, reps_min: 10, reps_max: 12, rest_seconds: 90 };
  // Returning: a set less, and no very heavy sets yet.
  return goal === "get_stronger" ? { ...full, sets: 3, reps_min: 8, reps_max: 10, rest_seconds: 120 } : { ...full, sets: Math.max(2, full.sets - 1) };
}

function fullDose(ex: ExerciseRow, goal: Goal): Dose {
  if (TIMED_SLUGS.has(ex.slug)) {
    const cardio = ex.muscle_groups.includes("Cardio");
    return { dose_type: "time", sets: 3, reps_min: null, reps_max: null, seconds: cardio ? 45 : 30, rest_seconds: 45 };
  }
  switch (goal) {
    case "get_stronger":
      return { dose_type: "reps", sets: 4, reps_min: 5, reps_max: 6, seconds: null, rest_seconds: 150 };
    case "build_muscle":
      return { dose_type: "reps", sets: 3, reps_min: 8, reps_max: 12, seconds: null, rest_seconds: 90 };
    case "lose_weight":
    case "endurance":
      return { dose_type: "reps", sets: 3, reps_min: 12, reps_max: 15, seconds: null, rest_seconds: 60 };
    case "stay_healthy":
      return { dose_type: "reps", sets: 3, reps_min: 10, reps_max: 12, seconds: null, rest_seconds: 75 };
  }
}

/**
 * Deterministic, rule-based exercise selection for one session (locked v1
 * scope: no AI). Filters the library by the user's equipment capabilities
 * and hard limitation conflicts, scores by overlap with the day's focus
 * muscles, then books a cardio warm-up + mobility warm-up, 4 to 6 main
 * movements (fewer days a week = more per day), and a cool-down. A focus that
 * spans both halves of the body gets one exercise per muscle, in order.
 */
export function selectSessionExercises(
  focusMuscles: string[],
  goal: Goal,
  equipment: Equipment,
  limitations: string[],
  library: ExerciseRow[],
  /** What the coach learned: exercise id → −5…5 (swaps lower it, picks raise it). */
  taste: ReadonlyMap<string, number> = new Map(),
  gear: readonly string[] = [],
  { level = "regular", daysPerWeek = 3 }: { level?: Level; daysPerWeek?: number } = {},
): SessionExerciseInsert[] {
  const count = mainCount(level, daysPerWeek);
  const possible = library.filter((ex) => canDo(ex, equipment, gear) && !conflictsHard(ex, limitations) && !(level === "new" && ex.difficulty >= 3));
  // Swapped away twice = not wanted. Kept only if the rest can't fill a session.
  const wanted = possible.filter((ex) => (taste.get(ex.id) ?? 0) > -2);
  const matches = (ex: ExerciseRow) => !ex.muscle_groups.includes("Mobility") && ex.muscle_groups.some((m) => focusMuscles.includes(m));
  const usable = wanted.filter(matches).length >= count ? wanted : possible;
  const bySlug = new Map(usable.map((ex) => [ex.slug, ex]));

  const out: SessionExerciseInsert[] = [];
  let order = 0;
  const push = (ex: ExerciseRow, flags: Partial<SessionExerciseInsert> = {}) => {
    const dose = doseFor(ex, goal, level);
    out.push({
      exercise_id: ex.id,
      order_index: order++,
      is_warmup: false,
      is_cooldown: false,
      is_optional: false,
      ...dose,
      ...flags,
    });
  };

  // Warm-up block: a few minutes of easy cardio (treadmill / bike / rope /
  // in-place, whatever the equipment allows), then one mobility drill.
  const cardioWarmup = CARDIO_WARMUP_SLUGS.map((s) => bySlug.get(s)).find(Boolean);
  if (cardioWarmup) {
    push(cardioWarmup, { is_warmup: true, sets: 1, dose_type: "time", seconds: 180, reps_min: null, reps_max: null, rest_seconds: 0 });
  }
  const warmup = mobilityWarmupOrder(focusMuscles)
    .map((s) => bySlug.get(s))
    .find((ex) => ex && ex.slug !== cardioWarmup?.slug);
  if (warmup) {
    push(warmup, { is_warmup: true, sets: 1, dose_type: "time", seconds: 60, reps_min: null, reps_max: null, rest_seconds: 0 });
  }

  const starter = (ex: ExerciseRow) => STARTERS.indexOf(ex.slug);
  const fit = (ex: ExerciseRow) =>
    level === "new" ? (starter(ex) >= 0 ? 2 - starter(ex) / 100 : 0) - (ex.difficulty - 1) * 1.5 : level === "returning" && ex.difficulty >= 3 ? -1.5 : 0;
  const mains = usable
    .filter((ex) => !ex.muscle_groups.includes("Mobility"))
    .map((ex) => ({ ex, score: ex.muscle_groups.filter((m) => focusMuscles.includes(m)).length }))
    .map((s) => ({ ...s, rank: s.score + Math.max(-1.5, Math.min(1.5, (taste.get(s.ex.id) ?? 0) * 0.5)) + fit(s.ex) }))
    .sort((a, b) => b.rank - a.rank || b.ex.difficulty - a.ex.difficulty);
  const onFocus = mains.filter((s) => s.score > 0);
  // With no equipment only one exercise trains the shoulders, and one exercise
  // is not a workout: fill up from the same half of the body, then the core.
  const region = [UPPER_MUSCLES, LOWER_MUSCLES].filter((group) => group.some((m) => focusMuscles.includes(m))).flat();
  const near = (ex: ExerciseRow) => (region.includes(ex.muscle_groups[0]) ? 2 : ex.muscle_groups.includes("Core") ? 1 : 0);
  const fillers = mains.filter((s) => s.score === 0).sort((a, b) => near(b.ex) - near(a.ex) || b.rank - a.rank);

  const seenPrimary = new Set<string>();
  let added = 0;
  if (region.length > UPPER_MUSCLES.length && region.length > LOWER_MUSCLES.length) {
    const order = [...focusMuscles, ...["Glutes", "Delts", "Chest", "Quads"].filter((m) => !focusMuscles.includes(m))];
    for (const muscle of order) {
      if (added >= count) break;
      const free = mains.filter(({ ex }) => !out.some((o) => o.exercise_id === ex.id));
      const best = free.find(({ ex }) => ex.muscle_groups[0] === muscle) ?? free.find(({ ex }) => ex.muscle_groups.includes(muscle));
      if (!best) continue;
      push(best.ex);
      added++;
    }
  }
  for (const { ex } of onFocus) {
    if (added >= count) break;
    if (out.some((o) => o.exercise_id === ex.id)) continue; // already the warm-up
    const primary = ex.muscle_groups[0];
    // First pass prefers variety across primary muscles; duplicates get a
    // second chance below if the session is still short.
    if (seenPrimary.has(primary) && added < count - 1) continue;
    seenPrimary.add(primary);
    push(ex);
    added++;
  }
  if (added < count) {
    for (const { ex } of [...onFocus, ...fillers]) {
      if (added >= count) break;
      if (out.some((o) => o.exercise_id === ex.id)) continue;
      push(ex);
      added++;
    }
  }

  const cooldown = COOLDOWN_SLUGS.map((s) => bySlug.get(s)).find(
    (ex) => ex && !out.some((o) => o.exercise_id === ex.id),
  );
  if (cooldown) {
    push(cooldown, { is_cooldown: true, sets: 1, dose_type: "time", seconds: 60, reps_min: null, reps_max: null, rest_seconds: 0 });
  }

  return out;
}

/** Rough session-length estimate in minutes, same math everywhere. */
export function estimateMinutes(
  rows: { dose_type: string; sets: number | null; reps_max: number | null; seconds: number | null; rest_seconds: number | null }[],
): number {
  let secs = 0;
  for (const r of rows) {
    const sets = r.sets ?? 1;
    const work = r.dose_type === "time" ? (r.seconds ?? 30) : (r.reps_max ?? 10) * 3;
    secs += sets * work + (r.rest_seconds ?? 60) * Math.max(0, sets - 1) + 40; // 40s transition
  }
  return Math.max(5, Math.round(secs / 60));
}
