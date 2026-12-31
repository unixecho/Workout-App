import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CoachContext } from "@/lib/coach/nudges";
import type { FuelItem } from "@/lib/coach/fuel";
import type { PlanDay } from "@/lib/data";
import { getDictionary, type Locale } from "@/lib/i18n";
import { usualGap } from "@/lib/plan/level";
import { liveStreak } from "@/lib/streak";
import { daysBetween } from "@/lib/time";
import type { FuelKind, Tone } from "@/lib/validation";

interface FuelRow { id: string; kind: string; name: string | null; unit: string; daily_target: number | string; step: number | string; remind_hours: number[]; sort: number }

/** What someone tracks, with today's totals. Empty before migration 0019. */
export async function getFuel(supabase: SupabaseClient, userId: string, date: string): Promise<FuelItem[]> {
  const [{ data: items }, { data: logs }] = await Promise.all([
    supabase.from("fuel_items").select("id, kind, name, unit, daily_target, step, remind_hours, sort").eq("user_id", userId).eq("archived", false).order("sort").order("created_at"),
    supabase.from("fuel_logs").select("item_id, amount").eq("user_id", userId).eq("local_date", date),
  ]);
  return toFuelItems((items ?? []) as FuelRow[], logs ?? []);
}
export function toFuelItems(items: FuelRow[], logs: { item_id: string; amount: number | string }[]): FuelItem[] {
  const totals = new Map<string, number>();
  for (const l of logs) totals.set(l.item_id, (totals.get(l.item_id) ?? 0) + Number(l.amount));
  return items.map((i) => ({
    id: i.id, kind: i.kind as FuelKind, name: i.name, unit: i.unit as FuelItem["unit"], dailyTarget: Number(i.daily_target), step: Number(i.step),
    remindHours: i.remind_hours ?? [], total: Math.round((totals.get(i.id) ?? 0) * 100) / 100,
  }));
}

export interface CoachRows {
  profile: { display_name?: string | null; why?: string | null; coach_tone?: string | null; quiet_start?: number | null; quiet_end?: number | null; weekday_availability?: number[] | null };
  prefs: { workout_reminder_enabled?: boolean; workout_reminder_time?: string | null; streak_risk_enabled?: boolean; fuel_enabled?: boolean; nudges_enabled?: boolean } | null;
  streak: { current_streak: number; longest_streak?: number; freeze_count?: number; last_credited_date: string | null } | null;
  days: PlanDay[];
  todayState: "todo" | "open" | "done";
  lastWorkout: string | null; // local date
  fuel: FuelItem[];
}

/** Database rows → what the coach needs. Used by Today, the phone's own reminders and web push. */
export function coachContext(rows: CoachRows, locale: Locale, now: { date: string; weekday: number }): CoachContext {
  const t = getDictionary(locale);
  const { profile, prefs, streak, days } = rows;
  const name = (day: PlanDay | undefined) => (day?.session_title ? (t.content.dayTitles[day.session_title] ?? day.session_title) : null);
  const today = days.find((d) => d.day_of_week === now.weekday);
  const next = Array.from({ length: 6 }, (_, i) => days.find((d) => d.day_of_week === (now.weekday + i + 1) % 7)).find((d) => d && !d.is_rest_day);
  const nudges = prefs?.nudges_enabled !== false;
  return {
    locale, tone: (profile.coach_tone ?? "coach") as Tone, name: (profile.display_name ?? "").split(" ")[0], why: profile.why ?? null,
    quietStart: profile.quiet_start ?? 22, quietEnd: profile.quiet_end ?? 8,
    reminderHour: Number.parseInt(prefs?.workout_reminder_time ?? "17", 10) || 17,
    trainingOn: nudges && prefs?.workout_reminder_enabled !== false, streakOn: nudges && prefs?.streak_risk_enabled !== false, fuelOn: nudges && prefs?.fuel_enabled !== false,
    streak: streak ? liveStreak({ current: streak.current_streak, longest: streak.longest_streak ?? 0, freezes: streak.freeze_count ?? 0, last: streak.last_credited_date }, now.date, profile.weekday_availability ?? []) : 0,
    daysSinceLast: rows.lastWorkout ? daysBetween(rows.lastWorkout, now.date) : null,
    usualGap: usualGap(profile.weekday_availability ?? []),
    today: today && !today.is_rest_day ? { title: name(today) ?? t.stats.workoutFallback, minutes: today.est_duration_min ?? 45, state: rows.todayState } : null,
    nextTitle: name(next ?? undefined), fuel: rows.fuel,
  };
}
