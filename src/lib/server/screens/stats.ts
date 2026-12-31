import "server-only";
import type { ComponentProps } from "react";
import type { StatsScreen } from "@/components/stats/StatsScreen";
import { exerciseName } from "@/lib/i18n/exercises";
import { getI18n } from "@/lib/i18n/server";
import { getActivePlan, requireProfile } from "@/lib/data";
import { estimateOneRepMax, normalizeSets } from "@/lib/coach/progression";
import { getLocalNow } from "@/lib/server/guard";
import { liveStreak } from "@/lib/streak";
import { addDays, daysBetween, localNow, weekStartOf } from "@/lib/time";
import type { UnitPref } from "@/lib/units";

export async function loadStats(): Promise<ComponentProps<typeof StatsScreen>> {
  const [{ supabase, user, profile }, now, { locale }] = await Promise.all([requireProfile(), getLocalNow(), getI18n()]);
  const [{ data: streak }, { data: logs }, plan, { data: weighIns }, { data: exLogs }, { count: badgesEarned }, { count: badgesTotal }] = await Promise.all([
    supabase.from("streaks").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("workout_logs").select("id, plan_day_id, started_at, duration_seconds, total_reps").eq("user_id", user.id).eq("status", "complete").order("started_at", { ascending: false }).limit(1000),
    getActivePlan(supabase, user.id),
    supabase.from("weigh_ins").select("weight_kg, logged_at").eq("user_id", user.id).order("logged_at", { ascending: false }).limit(180),
    supabase.from("exercise_logs").select("sets_completed, exercises(slug, name, muscle_groups), workout_logs!inner(user_id, status, started_at)")
      .eq("workout_logs.user_id", user.id).eq("workout_logs.status", "complete").eq("removed", false)
      .gte("workout_logs.started_at", `${addDays(now.date, -365)}T00:00:00Z`).limit(5000),
    supabase.from("user_badges").select("badge_id", { count: "exact", head: true }).eq("user_id", user.id).not("earned_at", "is", null),
    supabase.from("badges").select("id", { count: "exact", head: true }),
  ]);

  // Days are the person's own days, wherever the server is.
  const done = (logs ?? []).map((l) => ({ ...l, date: localNow(now.tz, new Date(l.started_at)).date }));
  const thisWeek = weekStartOf(now.date);
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const from = addDays(thisWeek, (i - 7) * 7);
    return done.filter((l) => { const d = daysBetween(from, l.date); return d >= 0 && d < 7; }).length;
  });

  const recent = addDays(now.date, -28);
  const balance = new Map<string, number>();
  const lifts = new Map<string, { slug: string; name: string; best: number; oneRep: number; points: Map<string, number> }>();
  let volumeKg = 0;
  for (const row of exLogs ?? []) {
    const ex = row.exercises as unknown as { slug: string; name: string; muscle_groups: string[] } | null;
    const { started_at: at } = row.workout_logs as unknown as { started_at: string };
    if (!ex) continue;
    const sets = normalizeSets(row.sets_completed);
    if (at.slice(0, 10) >= recent) for (const m of ex.muscle_groups) if (m !== "Mobility" && m !== "Warmup") balance.set(m, (balance.get(m) ?? 0) + sets.length);
    for (const s of sets) {
      if (!s.weight || !s.reps) continue;
      volumeKg += s.weight * s.reps;
      const lift = lifts.get(ex.slug) ?? { slug: ex.slug, name: exerciseName(ex, locale), best: 0, oneRep: 0, points: new Map<string, number>() };
      lift.best = Math.max(lift.best, s.weight);
      lift.oneRep = Math.max(lift.oneRep, estimateOneRepMax([s]) ?? s.weight);
      lift.points.set(at, Math.max(lift.points.get(at) ?? 0, s.weight));
      lifts.set(ex.slug, lift);
    }
  }
  const ranked = [...lifts.values()].sort((a, b) => b.points.size - a.points.size || b.best - a.best);
  const title = new Map((plan?.days ?? []).map((d) => [d.id, d.session_title ?? ""]));
  const live = liveStreak({ current: streak?.current_streak ?? 0, longest: streak?.longest_streak ?? 0, freezes: streak?.freeze_count ?? 0, last: streak?.last_credited_date ?? null }, now.date, profile.weekday_availability ?? []);

  return {
    name: profile.display_name ?? "",
    unit: (profile.unit_pref ?? "metric") as UnitPref,
    streak: live,
    longest: streak?.longest_streak ?? 0,
    freezes: streak?.freeze_count ?? 0,
    weekDone: done.filter((l) => l.date >= thisWeek).length,
    weekPlanned: plan?.days.filter((d) => !d.is_rest_day).length ?? 0,
    consistency: weeks,
    weighIns: (weighIns ?? []).map((w) => ({ kg: Number(w.weight_kg), at: w.logged_at })).reverse(),
    currentWeightKg: profile.weight_kg ? Number(profile.weight_kg) : null,
    targetWeightKg: profile.target_weight_kg ? Number(profile.target_weight_kg) : null,
    totals: { workouts: done.length, minutes: Math.round(done.reduce((n, l) => n + (l.duration_seconds ?? 0), 0) / 60), reps: done.reduce((n, l) => n + (l.total_reps ?? 0), 0), volumeKg: Math.round(volumeKg) },
    balance: [...balance].sort((a, b) => b[1] - a[1]).slice(0, 7),
    records: [...lifts.values()].sort((a, b) => b.oneRep - a.oneRep).slice(0, 5).map((l) => ({ name: l.name, kg: l.best, oneRepKg: l.oneRep })),
    progression: ranked.filter((l) => l.points.size >= 2).slice(0, 8).map((l) => ({ slug: l.slug, name: l.name, points: [...l.points].sort((a, b) => a[0].localeCompare(b[0])).slice(-40).map(([at, kg]) => ({ at, kg })) })),
    badges: { earned: badgesEarned ?? 0, total: badgesTotal ?? 0 },
    history: done.slice(0, 10).map((l) => ({ id: l.id, title: title.get(l.plan_day_id) ?? "", date: l.date, minutes: Math.round((l.duration_seconds ?? 0) / 60) })),
  };
}
