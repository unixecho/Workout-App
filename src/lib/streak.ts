import { addDays, daysBetween, weekdayOf } from "./time";

/**
 * Streak rules (docs/FD.md §12.1): planned rest days never break a streak and
 * count toward it; a missed training day uses a freeze if one is banked, and
 * breaks the streak otherwise. Pure — the server is the only writer.
 */
export interface StreakState {
  current: number;
  longest: number;
  freezes: number;
  last: string | null; // last credited local date
}

export const MAX_FREEZES = 2;
export const SESSIONS_PER_FREEZE = 7;

/** Training days strictly between `last` and `today` that nothing was logged on. */
export function missedBetween(last: string, today: string, trainingDays: number[]): number {
  const gap = daysBetween(last, today);
  if (gap <= 1) return 0;
  if (gap > 60) return gap;
  let missed = 0;
  for (let i = 1; i < gap; i++) if (trainingDays.includes(weekdayOf(addDays(last, i)))) missed++;
  // No fixed training days: a whole silent week still ends the streak.
  return missed === 0 && gap > 7 ? 1 + MAX_FREEZES : missed;
}

/** What to show today, before anything is logged: a broken streak reads 0. */
export function liveStreak(s: StreakState, today: string, trainingDays: number[]): number {
  if (!s.last) return 0;
  return missedBetween(s.last, today, trainingDays) > s.freezes ? 0 : s.current;
}

export function creditDay(s: StreakState, today: string, trainingDays: number[], totalSessions: number): StreakState & { frozeDays: number } {
  if (s.last && daysBetween(s.last, today) <= 0) return { ...s, frozeDays: 0 }; // already credited (or a clock moved back)
  const missed = s.last ? missedBetween(s.last, today, trainingDays) : 0;
  const saved = s.last !== null && missed <= s.freezes;
  const current = saved ? s.current + daysBetween(s.last!, today) - missed : 1;
  let freezes = saved ? s.freezes - missed : s.freezes;
  if (totalSessions > 0 && totalSessions % SESSIONS_PER_FREEZE === 0) freezes = Math.min(MAX_FREEZES, freezes + 1);
  return { current, longest: Math.max(s.longest, current), freezes, last: today, frozeDays: saved ? missed : 0 };
}
