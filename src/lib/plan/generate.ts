import type { Level } from "./level";

/**
 * v1 plan generator — deterministic, rule-based templates only, no LLM calls
 * (locked in CLAUDE.md). The shape of a week follows from three answers: the
 * goal, how many days there are, and how much someone trains today.
 *   1–2 days  whole body every time, so nothing waits a week or more
 *   3 days    whole body, or a split for someone who trains already
 *   4+ days   a split; someone new alternates strength with easy days
 */
export type Goal =
  | "lose_weight"
  | "build_muscle"
  | "get_stronger"
  | "endurance"
  | "stay_healthy";

export type Equipment = "none" | "park" | "basic" | "full_gym";

export interface DayTemplate {
  title: string;
  muscles: string[];
  minutes: number;
}

export interface GeneratedDay {
  dayOfWeek: number; // 0 = Monday .. 6 = Sunday
  isRestDay: boolean;
  sessionTitle: string | null;
  focusMuscles: string[];
  estDurationMin: number | null;
}

const T = {
  bodyA: { title: "Full Body A", muscles: ["Quads", "Chest", "Back", "Core"], minutes: 50 },
  bodyB: { title: "Full Body B", muscles: ["Hamstrings", "Delts", "Back", "Core"], minutes: 50 },
  push: { title: "Push — Chest & Triceps", muscles: ["Chest", "Triceps", "Delts"], minutes: 50 },
  pull: { title: "Pull — Back & Biceps", muscles: ["Back", "Biceps"], minutes: 50 },
  legs: { title: "Legs — Quads & Glutes", muscles: ["Quads", "Glutes"], minutes: 55 },
  upper: { title: "Upper — Shoulders & Arms", muscles: ["Delts", "Arms"], minutes: 45 },
  strength: { title: "Full Body — Strength", muscles: ["Compound", "Core"], minutes: 50 },
  squat: { title: "Legs — Squat Focus", muscles: ["Quads", "Glutes"], minutes: 60 },
  bench: { title: "Push — Bench Focus", muscles: ["Chest", "Triceps"], minutes: 55 },
  deadlift: { title: "Pull — Deadlift Focus", muscles: ["Back", "Hamstrings"], minutes: 60 },
  accessory: { title: "Full Body — Accessory", muscles: ["Compound", "Core"], minutes: 45 },
  intervals: { title: "Conditioning — Intervals", muscles: ["Cardio", "Core"], minutes: 35 },
  steady: { title: "Conditioning — Steady State", muscles: ["Cardio"], minutes: 40 },
  mobility: { title: "Mobility & Core", muscles: ["Core", "Mobility"], minutes: 30 },
} satisfies Record<string, DayTemplate>;

/** Seven days each; a week uses the first ones it needs. */
const SPLITS: Record<Goal, DayTemplate[]> = {
  build_muscle: [T.push, T.pull, T.legs, T.upper, T.strength, T.mobility, T.steady],
  get_stronger: [T.squat, T.bench, T.deadlift, T.accessory, T.mobility, T.upper, T.steady],
  lose_weight: [T.intervals, T.push, T.pull, T.legs, T.strength, T.steady, T.mobility],
  endurance: [T.intervals, T.strength, T.steady, T.mobility, T.intervals, T.bodyA, T.steady],
  stay_healthy: [T.push, T.pull, T.mobility, T.legs, T.intervals, T.steady, T.mobility],
};
const GENTLE = [T.bodyA, T.steady, T.bodyB, T.mobility, T.bodyA, T.steady, T.mobility];

function shapeOf(goal: Goal, days: number, level: Level): DayTemplate[] {
  const cardio = level === "new" ? T.steady : T.intervals;
  if (days <= 1) return [T.bodyA];
  if (days === 2) return goal === "endurance" ? [T.bodyA, cardio] : [T.bodyA, T.bodyB];
  if (days === 3) {
    if (goal === "lose_weight") return [T.bodyA, cardio, T.bodyB];
    if (goal === "endurance") return [cardio, T.bodyA, T.steady];
    if (goal === "stay_healthy") return [T.bodyA, T.mobility, T.bodyB];
    return level === "regular" ? SPLITS[goal] : [T.bodyA, T.bodyB, T.bodyA];
  }
  if (level === "new") return GENTLE;
  if (days === 4 && goal === "lose_weight") return [T.bodyA, T.intervals, T.bodyB, T.steady];
  if (days === 4 && goal === "stay_healthy") return [T.bodyA, T.mobility, T.bodyB, T.intervals];
  return SPLITS[goal];
}

/** `activeDays[i]` — true if the user trains on weekday `i` (0=Mon..6=Sun). */
export function generateWeek(goal: Goal, activeDays: boolean[], level: Level = "regular"): GeneratedDay[] {
  const shape = shapeOf(goal, activeDays.filter(Boolean).length, level);
  let used = 0;
  return activeDays.map((isActive, dayOfWeek) => {
    if (!isActive) return { dayOfWeek, isRestDay: true, sessionTitle: null, focusMuscles: [], estDurationMin: null };
    const day = shape[used++ % shape.length];
    return { dayOfWeek, isRestDay: false, sessionTitle: day.title, focusMuscles: day.muscles, estDurationMin: level === "new" ? Math.round((day.minutes * 0.7) / 5) * 5 : day.minutes };
  });
}
