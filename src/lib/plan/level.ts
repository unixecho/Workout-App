/**
 * How much someone trains today, which decides how the coach treats them:
 *   new        never trained: few, guided moves, two sets, time to learn them
 *   returning  knows the moves, the body needs a few weeks to catch up
 *   regular    trains already: full volume, and the most out of each day
 */
export const LEVELS = ["new", "returning", "regular"] as const;
export type Level = (typeof LEVELS)[number];
export const asLevel = (value: unknown): Level => LEVELS.find((l) => l === value) ?? "regular";

/** With one or two days a week each session has to cover more. */
export function mainCount(level: Level, daysPerWeek: number): number {
  if (daysPerWeek <= 1) return level === "regular" ? 6 : 5;
  return daysPerWeek === 2 ? 5 : 4;
}

/** A long pause: muscles come back fast, but not on day one. */
export const LONG_BREAK_DAYS = 21;
const READY_AFTER: Record<Level, number> = { new: 12, returning: 6, regular: Infinity };

/** What the coach offers next. The person decides; nothing changes by itself. */
export function levelOffer(level: Level, workoutsSince: number, daysSinceLast: number | null): "up" | "ease" | null {
  if (daysSinceLast !== null && daysSinceLast >= LONG_BREAK_DAYS && level === "regular") return "ease";
  return workoutsSince >= READY_AFTER[level] && (daysSinceLast ?? 0) < LONG_BREAK_DAYS ? "up" : null;
}

/** The longest normal pause between two training days, so once a week is never called "missed". */
export function usualGap(weekdays: readonly number[]): number {
  if (!weekdays.length) return 7;
  const d = [...weekdays].sort((a, b) => a - b);
  return Math.max(...d.map((x, i) => (i + 1 < d.length ? d[i + 1] : d[0] + 7) - x));
}
