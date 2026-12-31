import type { LoadKind } from "@/lib/plan/gear";
import { LONG_BREAK_DAYS } from "@/lib/plan/level";

/**
 * Next-session targets from what was actually lifted (double progression, the
 * method most trainers use): earn the top of the rep range, then add weight.
 * Rule-based and explainable — every suggestion carries its reason.
 */
export interface LoggedSet { reps?: number; seconds?: number; weight?: number }
export interface PastSession { date: string; sets: LoggedSet[]; effort?: number | null } // newest first
export interface Target { doseType: "reps" | "time"; sets: number; repsMin: number | null; repsMax: number | null; seconds: number | null; load: LoadKind }
export type Reason = "first" | "add_weight" | "add_reps" | "repeat" | "back_off" | "add_time" | "easy_jump" | "comeback";
export interface Suggestion {
  reason: Reason;
  weight: number | null; // kg
  reps: number | null;
  seconds: number | null;
  last: { date: string; reps: number | null; seconds: number | null; weight: number | null; sets: number } | null;
}

/** Sets are stored as plain numbers in the oldest logs. */
export function normalizeSets(raw: unknown, doseType: "reps" | "time" = "reps"): LoggedSet[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((s): LoggedSet[] => {
    if (typeof s === "number") return [doseType === "time" ? { seconds: s } : { reps: s }];
    return s && typeof s === "object" ? [s as LoggedSet] : [];
  });
}

const STEP: Record<LoadKind, number> = { barbell: 2.5, dumbbell: 2, machine: 2.5, bodyweight: 2.5 };
export const roundTo = (value: number, step: number) => Math.max(step, Math.round(value / step) * step);

export function topWeight(sets: LoggedSet[]): number | null {
  const w = Math.max(0, ...sets.map((s) => s.weight ?? 0));
  return w > 0 ? w : null;
}

/** After a long pause the old weight is a bad first guess. */
function comebackFactor(last: string, today: string): number | null {
  const days = (Date.parse(today) - Date.parse(last)) / 86_400_000;
  return days >= 180 ? 0.7 : days >= 60 ? 0.8 : days >= LONG_BREAK_DAYS ? 0.9 : null;
}

export function suggest(target: Target, history: PastSession[], today = new Date().toISOString()): Suggestion {
  const past = history.filter((h) => h.sets.length > 0);
  const last = past[0];
  const min = target.repsMin ?? 8;
  const max = target.repsMax ?? Math.max(min, 12);
  if (!last) return { reason: "first", weight: null, reps: target.doseType === "reps" ? min : null, seconds: target.seconds, last: null };

  if (target.doseType === "time") {
    const best = Math.max(0, ...last.sets.map((s) => s.seconds ?? 0));
    const goal = target.seconds ?? 30;
    const held = last.sets.length >= target.sets && last.sets.every((s) => (s.seconds ?? 0) >= goal);
    const summary = { date: last.date, reps: null, seconds: best, weight: topWeight(last.sets), sets: last.sets.length };
    if (held && last.effort !== 3) return { reason: "add_time", weight: summary.weight, reps: null, seconds: Math.min(goal * 2, best + (goal >= 60 ? 15 : 5)), last: summary };
    return { reason: "repeat", weight: summary.weight, reps: null, seconds: goal, last: summary };
  }

  const weight = topWeight(last.sets);
  const working = weight ? last.sets.filter((s) => (s.weight ?? 0) >= weight) : last.sets;
  const low = Math.min(...working.map((s) => s.reps ?? 0));
  const summary = { date: last.date, reps: low, seconds: null, weight, sets: last.sets.length };
  const didAllSets = last.sets.length >= target.sets;
  const step = STEP[target.load];
  const hit = (goal: number) => didAllSets && low >= goal;

  const comeback = comebackFactor(last.date, today);
  if (weight && comeback) return { reason: "comeback", weight: Math.min(weight, roundTo(weight * comeback, step)), reps: min, seconds: null, last: summary };
  if (weight) {
    if (hit(max) && last.effort !== 3) {
      // Easy and at the top: a jump of about 5 %, never under one step.
      const jump = last.effort === 1 ? Math.max(step * 2, roundTo(weight * 0.05, step)) : step;
      return { reason: last.effort === 1 ? "easy_jump" : "add_weight", weight: roundTo(weight + jump, step / 2), reps: min, seconds: null, last: summary };
    }
    const before = past[1];
    const missedTwice = low < min && before && topWeight(before.sets) !== null && topWeight(before.sets)! >= weight && Math.min(...before.sets.map((s) => s.reps ?? 0)) < min;
    if (missedTwice) return { reason: "back_off", weight: Math.min(weight - step / 2, roundTo(weight * 0.9, step)), reps: min, seconds: null, last: summary };
    if (low < min || !didAllSets || last.effort === 3) return { reason: "repeat", weight, reps: Math.max(min, Math.min(max, low)), seconds: null, last: summary };
    return { reason: "add_reps", weight, reps: Math.min(max, low + 1), seconds: null, last: summary };
  }

  if (comeback) return { reason: "comeback", weight: null, reps: Math.max(1, Math.min(min, Math.round(low * comeback))), seconds: null, last: summary };
  // Bodyweight: reps are the load, so the range is a floor rather than a cap.
  if (!didAllSets || low < min || last.effort === 3) return { reason: "repeat", weight: null, reps: Math.max(min, Math.min(low, max)), seconds: null, last: summary };
  return { reason: "add_reps", weight: null, reps: Math.min(max * 2, low + (last.effort === 1 ? 2 : 1)), seconds: null, last: summary };
}

export interface RecordHit { exerciseId: string; weight: number; previous: number | null }
/** Heaviest weight ever on an exercise. A first-ever weight is a baseline, not a record. */
export function newRecords(now: { exerciseId: string; sets: LoggedSet[] }[], bestBefore: ReadonlyMap<string, number>): RecordHit[] {
  return now.flatMap(({ exerciseId, sets }) => {
    const weight = topWeight(sets);
    const previous = bestBefore.get(exerciseId) ?? null;
    return weight && previous !== null && weight > previous ? [{ exerciseId, weight, previous }] : [];
  });
}

/** Estimated one-rep max (Epley), only from sets where it is meaningful. */
export function estimateOneRepMax(sets: LoggedSet[]): number | null {
  const values = sets.filter((s) => (s.weight ?? 0) > 0 && (s.reps ?? 0) >= 1 && s.reps! <= 12).map((s) => (s.reps === 1 ? s.weight! : s.weight! * (1 + s.reps! / 30)));
  return values.length ? Math.round(Math.max(...values) * 2) / 2 : null;
}
