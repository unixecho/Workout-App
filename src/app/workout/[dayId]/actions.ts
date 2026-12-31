"use server";

import { logError } from "@/lib/server/log";
import { exerciseName } from "@/lib/i18n/exercises";
import { getI18n } from "@/lib/i18n/server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { badgeMet, type BadgeRule } from "@/lib/badges";
import { newRecords, normalizeSets, topWeight } from "@/lib/coach/progression";
import { ActionError, check, getTimeZone, parse, requireUser } from "@/lib/server/guard";
import { creditDay } from "@/lib/streak";
import { addDays, daysBetween, localNow, startOfLocalDay, weekStartOf } from "@/lib/time";
import * as v from "@/lib/validation";
import type { z } from "zod";

/** A workout left open longer than this is over: the next one starts fresh. */
const OPEN_HOURS = 18;

/**
 * Find or create the in-progress log for this plan day. A workout trained
 * without reception arrives later with the id and start time the phone gave it.
 */
export async function ensureWorkoutLog(planDayId: string, trained?: { id: string; startedAt: string } | null): Promise<string> {
  const { supabase, user } = await requireUser();
  const day = parse(v.uuid, planDayId);
  const id = trained ? parse(v.uuid, trained.id) : null;
  const startedAt = new Date(parse(v.recentTime, trained?.startedAt ?? new Date().toISOString()));
  const { data: existing } = await supabase
    .from("workout_logs").select("id").eq("user_id", user.id).eq("plan_day_id", day).eq("status", "in_progress")
    .gte("started_at", new Date(startedAt.getTime() - OPEN_HOURS * 3_600_000).toISOString()).order("started_at", { ascending: false }).limit(1).maybeSingle();
  if (existing) return existing.id;
  const { data: created, error } = await supabase.from("workout_logs").insert({ ...(id && { id, started_at: startedAt.toISOString() }), user_id: user.id, plan_day_id: day, status: "in_progress" }).select("id").single();
  check(error, "start workout");
  return created!.id;
}

/** Toggle one exercise's completion inside an open workout. RLS pins the log to its owner. */
export async function setExerciseLogged(workoutLogId: string, exerciseId: string, logged: boolean, setsCompleted: z.input<typeof v.loggedSets>) {
  const { supabase } = await requireUser();
  const log = parse(v.uuid, workoutLogId);
  const exercise = parse(v.uuid, exerciseId);
  const sets = parse(v.loggedSets, setsCompleted);
  // Delete-then-insert keeps it idempotent: never two rows for one exercise.
  const cleared = await supabase.from("exercise_logs").delete().eq("workout_log_id", log).eq("exercise_id", exercise);
  check(cleared.error, "clear exercise log");
  if (logged === true) {
    const { error } = await supabase.from("exercise_logs").insert({ workout_log_id: log, exercise_id: exercise, sets_completed: sets });
    check(error, "log exercise");
  }
}

export interface WorkoutResult {
  newBadges: { key: string; name: string; description: string }[];
  records: { exercise: string; weight: number }[];
  streak: number;
  frozeDays: number;
  minutes: number;
  reps: number;
  volumeKg: number;
  late?: boolean; // finished without reception: streak, records and badges follow
}

/**
 * Finish the workout. The browser says only "I'm done": duration, reps,
 * records, streak and badges are all computed here from the log, and written
 * with the service role (their owner can read them, not write them).
 */
export async function completeWorkout(workoutLogId: string, finishedAt?: string | null): Promise<WorkoutResult> {
  const { supabase, user } = await requireUser();
  const logId = parse(v.uuid, workoutLogId);
  const end = Math.min(Date.now(), Date.parse(parse(v.recentTime, finishedAt ?? new Date().toISOString())));
  const tz = await getTimeZone();
  const admin = createAdminClient();

  const [{ data: log }, { data: entries }] = await Promise.all([
    supabase.from("workout_logs").select("id, started_at, plan_day_id, status").eq("id", logId).eq("user_id", user.id).maybeSingle(),
    supabase.from("exercise_logs").select("exercise_id, sets_completed, exercises(slug, name)").eq("workout_log_id", logId).eq("removed", false),
  ]);
  if (!log) throw new ActionError("forbidden");
  if (!entries?.length) throw new ActionError("invalid"); // nothing was done

  const done = entries.map((e) => {
    const ex = e.exercises as unknown as { slug: string; name: string } | null;
    return { exerciseId: e.exercise_id as string, slug: ex?.slug ?? "", name: ex?.name ?? "", sets: normalizeSets(e.sets_completed) };
  });
  const allSets = done.flatMap((d) => d.sets);
  const reps = Math.min(20_000, allSets.reduce((n, s) => n + (s.reps ?? 0), 0));
  const volumeKg = Math.round(allSets.reduce((n, s) => n + (s.weight ?? 0) * (s.reps ?? 0), 0));
  // A workout left open overnight did not take 14 hours.
  const seconds = Math.min(4 * 3600, Math.max(60, Math.round((end - Date.parse(log.started_at)) / 1000)));

  // Claim it. Only one call can move it out of "in progress", so a double tap
  // or a retry never credits the streak or publishes twice.
  const { data: claimed, error: claimError } = await admin
    .from("workout_logs").update({ status: "complete", completed_at: new Date(Math.max(end, Date.parse(log.started_at))).toISOString(), duration_seconds: seconds, total_reps: reps })
    .eq("id", logId).eq("user_id", user.id).eq("status", "in_progress").select("id");
  check(claimError, "complete workout");
  const minutes = Math.round(seconds / 60);
  if (!claimed?.length) return { newBadges: [], records: [], streak: 0, frozeDays: 0, minutes, reps, volumeKg };

  // A session is credited to the local day it was started on (FD §6).
  const started = localNow(tz, new Date(log.started_at));
  const weekStart = weekStartOf(started.date);
  const [{ data: past }, { data: profile }, { data: streakRow }, { data: catalog }, { data: mine }, { data: planned }, { data: before }, { count: friends }, { count: bumps }, { data: day }] = await Promise.all([
    supabase.from("workout_logs").select("id, plan_day_id, total_reps, duration_seconds, started_at").eq("user_id", user.id).eq("status", "complete").order("started_at", { ascending: false }).limit(2000),
    supabase.from("profiles").select("*").eq("user_id", user.id).single(),
    supabase.from("streaks").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("badges").select("id, key, name, description, unlock_rule"),
    supabase.from("user_badges").select("badge_id, earned_at").eq("user_id", user.id),
    log.plan_day_id ? supabase.from("session_exercises").select("exercise_id, is_optional, dose_type, sets, reps_min, seconds").eq("plan_day_id", log.plan_day_id) : Promise.resolve({ data: [] }),
    supabase.from("exercise_logs").select("exercise_id, sets_completed, workout_logs!inner(user_id, status)").eq("workout_logs.user_id", user.id).eq("workout_logs.status", "complete").neq("workout_log_id", logId).in("exercise_id", done.map((d) => d.exerciseId)).limit(1000),
    supabase.from("friendships").select("user_a", { count: "exact", head: true }),
    supabase.from("fist_bumps").select("event_id", { count: "exact", head: true }).eq("from_user_id", user.id),
    log.plan_day_id ? supabase.from("plan_days").select("session_title, plan_id").eq("id", log.plan_day_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const sessions = past?.length ?? 1;
  const doneIds = new Set(done.map((d) => d.exerciseId));
  const required = (planned ?? []).filter((p) => !p.is_optional);
  const full = required.every((p) => doneIds.has(p.exercise_id));

  // ---- streak: full sessions only (FD §12.1), once per day ----
  const was = { current: streakRow?.current_streak ?? 0, longest: streakRow?.longest_streak ?? 0, freezes: streakRow?.freeze_count ?? 0, last: (streakRow?.last_credited_date as string | null) ?? null };
  const streak = full ? creditDay(was, started.date, profile?.weekday_availability ?? [], sessions) : { ...was, frozeDays: 0 };
  if (full && streak.last !== was.last) {
    const { error } = await admin.from("streaks").upsert({
      user_id: user.id, current_streak: streak.current, longest_streak: streak.longest, freeze_count: streak.freezes, last_credited_date: streak.last, updated_at: new Date().toISOString(),
    });
    if (error) logError("streak", error);
  }

  // ---- records ----
  const { locale } = await getI18n();
  const best = new Map<string, number>();
  for (const b of before ?? []) {
    const w = topWeight(normalizeSets(b.sets_completed));
    if (w && w > (best.get(b.exercise_id) ?? 0)) best.set(b.exercise_id, w);
  }
  const nameOf = new Map(done.map((d) => [d.exerciseId, exerciseName(d, locale)]));
  const records = newRecords(done, best).map((r) => ({ exercise: nameOf.get(r.exerciseId) ?? "", weight: r.weight }));

  // ---- badges ----
  const thisWeek = new Set((past ?? []).filter((p) => p.started_at >= startOfLocalDay(weekStart, tz).toISOString() && p.started_at < startOfLocalDay(addDays(weekStart, 7), tz).toISOString()).map((p) => p.plan_day_id));
  const { data: slots } = day?.plan_id ? await supabase.from("plan_days").select("id").eq("plan_id", day.plan_id).eq("is_rest_day", false) : { data: [] };
  const maxLoadBySlug = Object.fromEntries(done.map((d) => [d.slug, topWeight(d.sets) ?? 0]));
  const previousStart = past?.find((p) => p.id !== logId)?.started_at;
  const target = profile?.target_weight_kg ? Number(profile.target_weight_kg) : null;
  const facts = {
    sessions, streak: streak.current,
    reps: (past ?? []).reduce((n, p) => n + (p.total_reps ?? 0), 0),
    minutes: Math.round((past ?? []).reduce((n, p) => n + (p.duration_seconds ?? 0), 0) / 60),
    startHour: started.hour,
    gapDays: previousStart ? daysBetween(localNow(tz, new Date(previousStart)).date, started.date) : null,
    maxLoad: Math.max(0, ...Object.values(maxLoadBySlug)), maxLoadBySlug, dayLoad: volumeKg,
    weekDone: !!slots?.length && slots.every((s) => thisWeek.has(s.id)),
    goalReached: profile?.goal === "lose_weight" && target !== null && profile.weight_kg !== null && Number(profile.weight_kg) <= target,
    perfect: required.length > 0 && required.every((p) => {
      const sets = done.find((d) => d.exerciseId === p.exercise_id)?.sets ?? [];
      return sets.length >= (p.sets ?? 1) && sets.every((s) => (p.dose_type === "time" ? (s.seconds ?? 0) >= (p.seconds ?? 0) : (s.reps ?? 0) >= (p.reps_min ?? 0)));
    }),
    friends: friends ?? 0, bumps: bumps ?? 0,
  };
  const earned = new Set((mine ?? []).filter((b) => b.earned_at).map((b) => b.badge_id));
  const newBadges = (catalog ?? []).filter((b) => !earned.has(b.id) && badgeMet(b.unlock_rule as BadgeRule, facts));
  if (newBadges.length) {
    const { error } = await admin.from("user_badges").upsert(newBadges.map((b) => ({ user_id: user.id, badge_id: b.id, earned_at: new Date().toISOString() })), { onConflict: "user_id,badge_id" });
    if (error) logError("badges", error);
  }

  // ---- feed (fan-out to friends happens in the database) ----
  const visible = profile?.activity_visibility !== "private" && user.is_anonymous !== true;
  const actor = { actor_name: profile?.display_name ?? "Someone", actor_handle: profile?.handle ?? "" };
  await admin.from("activity_events").insert([
    { user_id: user.id, type: "session_completed", visible_to_friends: visible, payload: { ...actor, session_title: day?.session_title ?? "a workout", streak: streak.current, records: records.length } },
    ...newBadges.map((b) => ({ user_id: user.id, type: "badge_earned", visible_to_friends: visible, payload: { ...actor, badge_name: b.name } })),
  ]);

  for (const p of ["/today", "/stats", "/friends", "/badges"]) revalidatePath(p);
  return { newBadges: newBadges.map(({ key, name, description }) => ({ key, name, description })), records, streak: streak.current, frozeDays: streak.frozeDays, minutes, reps, volumeKg };
}

/** "How was it?" — the answer sets the size of the next step. */
export async function rateWorkout(workoutLogId: string, effort: number) {
  const { user } = await requireUser();
  if (![1, 2, 3].includes(effort)) throw new ActionError("invalid");
  // A finished log is read-only to its owner, so the server writes this one field.
  const { error } = await createAdminClient().from("workout_logs").update({ effort }).eq("id", parse(v.uuid, workoutLogId)).eq("user_id", user.id).eq("status", "complete");
  check(error, "rate workout");
}
