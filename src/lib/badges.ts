/** The one badge rule engine (docs/TD.md). Pure: facts in, yes or no out. */
export interface BadgeRule { type: string; threshold?: number | string; exercise?: string }
export interface BadgeFacts {
  sessions: number;
  streak: number;
  reps: number;
  minutes: number;
  startHour: number;
  gapDays: number | null; // days since the previous completed session
  maxLoad: number;
  maxLoadBySlug: Record<string, number>;
  dayLoad: number; // Σ weight × reps, kg
  weekDone: boolean;
  goalReached: boolean;
  perfect: boolean;
  friends: number;
  bumps: number;
}

export function badgeMet(rule: BadgeRule, f: BadgeFacts): boolean {
  const n = Number(rule.threshold);
  const hour = parseInt(String(rule.threshold), 10);
  switch (rule.type) {
    case "total_sessions_gte": return f.sessions >= n;
    case "streak_length_gte": return f.streak >= n;
    case "cumulative_reps_gte": return f.reps >= n;
    case "cumulative_minutes_gte": return f.minutes >= n;
    case "session_time_before": return f.startHour >= 3 && f.startHour < hour;
    case "session_time_after": return f.startHour >= hour;
    case "comeback_gap_days": return f.gapDays !== null && f.gapDays >= n;
    case "milestone_loading": return (rule.exercise && rule.exercise !== "any" ? (f.maxLoadBySlug[rule.exercise] ?? 0) : f.maxLoad) >= n;
    // The badge is "1000 lb Day"; loads are stored in kilograms.
    case "total_daily_loading": return f.dayLoad * 2.20462 >= n;
    case "full_week": return f.weekDone;
    case "goal_reached": return f.goalReached;
    case "perfect_form": return f.perfect;
    case "friend_count_gte": return f.friends >= n;
    case "fistbumps_given_gte": return f.bumps >= n;
    default: return false;
  }
}
