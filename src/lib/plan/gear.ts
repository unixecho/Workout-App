import type { Gear } from "@/lib/validation";
import type { Equipment } from "./generate";

/**
 * What each exercise needs, so a home gym with a barbell gets barbell lifts
 * and one with only bands does not get dumbbell work. Anything not listed
 * falls back to its environment tag (none / park / basic / full_gym).
 */
const NEEDS: Record<string, Gear[]> = {
  "band-row": ["bands"], "band-pull-apart": ["bands"],
  "db-row": ["dumbbells"], "db-shoulder-press": ["dumbbells"], "db-rdl": ["dumbbells"], "goblet-squat": ["dumbbells"],
  "db-lateral-raise": ["dumbbells"], "db-hammer-curl": ["dumbbells"],
  "db-bench-press": ["dumbbells", "bench"], "incline-db-press": ["dumbbells", "bench"],
  "barbell-back-squat": ["barbell"], "barbell-front-squat": ["barbell"], "barbell-deadlift": ["barbell"], "barbell-romanian-deadlift": ["barbell"],
  "barbell-overhead-press": ["barbell"], "barbell-bent-over-row": ["barbell"], "ez-bar-curl": ["barbell"], "landmine-press": ["barbell"],
  "barbell-bench-press": ["barbell", "bench"], "barbell-incline-press": ["barbell", "bench"], "barbell-hip-thrust": ["barbell", "bench"],
  "pull-up": ["pullup_bar"], "chin-up": ["pullup_bar"], "hanging-knee-raise": ["pullup_bar"], "dead-hang": ["pullup_bar"],
  "bench-dip": ["bench"], "step-up": ["bench"],
  "cable-tricep-pushdown": ["cable"], "cable-curl": ["cable"], "cable-fly": ["cable"], "face-pull": ["cable"], "cable-crunch": ["cable"],
  "cable-lateral-raise": ["cable"], "straight-arm-pulldown": ["cable"], "cable-overhead-triceps": ["cable"], "cable-pull-through": ["cable"],
};
/** A kettlebell does the job of one dumbbell for these. */
const KETTLEBELL_OK = new Set(["goblet-squat", "db-row", "db-rdl"]);

// Not a linear tier: a home kit and a calisthenics park are different
// capabilities, neither a superset of the other.
const ALLOWED: Record<Equipment, ReadonlySet<Equipment>> = {
  none: new Set(["none"]),
  park: new Set(["none", "park"]),
  basic: new Set(["none", "basic"]),
  full_gym: new Set(["none", "park", "basic", "full_gym"]),
};

/** True when someone training at `place` can perform an exercise tagged `needs`. */
export function equipmentAllows(place: Equipment, needs: Equipment): boolean {
  return (ALLOWED[place] ?? ALLOWED.none).has(needs);
}

export function canDo(ex: { slug: string; equipment: Equipment }, place: Equipment, gear: readonly string[] = []): boolean {
  if (place !== "basic" || gear.length === 0) return equipmentAllows(place, ex.equipment);
  if (ex.equipment === "none") return true;
  const needs = NEEDS[ex.slug];
  if (!needs) return ex.equipment === "basic"; // e.g. a jump rope
  return needs.every((g) => gear.includes(g) || (g === "dumbbells" && gear.includes("kettlebell") && KETTLEBELL_OK.has(ex.slug)));
}

export type LoadKind = "barbell" | "dumbbell" | "machine" | "bodyweight";
/** What is being loaded decides the smallest sensible jump in weight. */
export function loadKind(slug: string, equipment: string): LoadKind {
  const needs = NEEDS[slug] ?? [];
  if (needs.includes("barbell") || slug.startsWith("smith-") || slug === "t-bar-row") return "barbell";
  if (needs.includes("dumbbells")) return "dumbbell";
  if (equipment === "none" || equipment === "park" || needs.includes("bands") || slug === "back-extension" || slug === "roman-chair-leg-raise") return "bodyweight";
  return "machine";
}
