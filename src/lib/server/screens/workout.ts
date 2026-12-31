import "server-only";
import type { ComponentProps } from "react";
import type { WorkoutPlayer } from "@/components/workout/WorkoutPlayer";
import { notFound } from "next/navigation";
import { type PlayerExercise } from "@/components/workout/WorkoutPlayer";
import { normalizeSets, suggest, type PastSession } from "@/lib/coach/progression";
import { requireProfile } from "@/lib/data";
import { exerciseCue, exerciseName, sentence } from "@/lib/i18n/exercises";
import { getI18n } from "@/lib/i18n/server";
import { adaptationNote, type ExerciseRow } from "@/lib/plan/exercises";
import { loadKind } from "@/lib/plan/gear";
import { uuid } from "@/lib/validation";

type LibraryRow = ExerciseRow & { demo_keyframes: { pattern?: string }; form_cues: string | null; common_mistakes: string[] | null };

export async function loadWorkout(dayId: string): Promise<ComponentProps<typeof WorkoutPlayer>> {
  if (!uuid.safeParse(dayId).success) notFound();
  const { supabase, user, profile, isGuest } = await requireProfile();
  const { locale, t } = await getI18n();

  const [{ data: day }, { data: rows }, { data: openLogs }] = await Promise.all([
    supabase.from("plan_days").select("id, session_title, focus_muscles, est_duration_min").eq("id", dayId).maybeSingle(),
    supabase.from("session_exercises")
      .select("id, order_index, is_warmup, is_cooldown, is_optional, dose_type, sets, reps_min, reps_max, seconds, rest_seconds, exercises(id, slug, name, muscle_groups, equipment, difficulty, demo_keyframes, form_cues, common_mistakes, adaptations)")
      .eq("plan_day_id", dayId).order("order_index"),
    supabase.from("workout_logs").select("id").eq("user_id", user.id).eq("plan_day_id", dayId).eq("status", "in_progress").gte("started_at", new Date(Date.now() - 18 * 3_600_000).toISOString()).order("started_at", { ascending: false }),
  ]);
  if (!day) notFound();

  const items = (rows ?? []).map((r) => ({ ...r, ex: r.exercises as unknown as LibraryRow }));
  const ids = items.map((i) => i.ex.id);
  const openLog = openLogs?.[0]?.id ?? null;
  const [{ data: logged }, { data: past }] = await Promise.all([
    openLog ? supabase.from("exercise_logs").select("exercise_id").eq("workout_log_id", openLog).eq("removed", false) : Promise.resolve({ data: [] as { exercise_id: string }[] }),
    // workout_logs(*) so this works before and after migration 0019 adds `effort`.
    ids.length ? supabase.from("exercise_logs").select("exercise_id, sets_completed, workout_logs!inner(*)").eq("workout_logs.user_id", user.id).eq("workout_logs.status", "complete").in("exercise_id", ids).limit(1000) : Promise.resolve({ data: [] }),
  ]);
  const doneIds = new Set((logged ?? []).map((l) => l.exercise_id));
  const history = new Map<string, PastSession[]>();
  for (const row of past ?? []) {
    const log = row.workout_logs as unknown as { started_at: string; effort?: number | null };
    history.set(row.exercise_id, [...(history.get(row.exercise_id) ?? []), { date: log.started_at, sets: normalizeSets(row.sets_completed), effort: log.effort }]);
  }
  for (const list of history.values()) list.sort((a, b) => b.date.localeCompare(a.date));

  const exercises: PlayerExercise[] = items.map(({ ex, ...r }) => {
    const main = !r.is_warmup && !r.is_cooldown;
    const doseType = r.dose_type as "reps" | "time";
    const load = loadKind(ex.slug, ex.equipment);
    return {
      id: r.id, exerciseId: ex.id, slug: ex.slug, name: exerciseName(ex, locale), pattern: ex.demo_keyframes?.pattern ?? "squat", muscles: ex.muscle_groups ?? [],
      formCue: exerciseCue(ex, locale), mistakes: ex.common_mistakes ?? [], mistakesShown: (ex.common_mistakes ?? []).map((m) => sentence(m, locale)), adaptation: sentence(adaptationNote(ex, profile.limitations ?? []), locale),
      isWarmup: r.is_warmup, isCooldown: r.is_cooldown, isOptional: r.is_optional,
      doseType, sets: r.sets ?? 1, repsMin: r.reps_min, repsMax: r.reps_max, seconds: r.seconds, restSeconds: main ? (r.rest_seconds ?? 60) : 0,
      weighted: doseType === "reps" && load !== "bodyweight",
      suggestion: main ? suggest({ doseType, sets: r.sets ?? 1, repsMin: r.reps_min, repsMax: r.reps_max, seconds: r.seconds, load }, history.get(ex.id) ?? []) : null,
      done: doneIds.has(ex.id),
    };
  });

  const title = day.session_title ? (t.content.dayTitles[day.session_title] ?? day.session_title) : t.stats.workoutFallback;
  const muscles = (day.focus_muscles ?? []).map((m: string) => t.content.muscles[m] ?? m);
  return {
    dayId: day.id,
    title,
    subtitle: t.player.subtitle(muscles, day.est_duration_min ?? 45),
    exercises,
    existingLogId: openLog,
    unit: profile.unit_pref === "imperial" ? "imperial" : "metric",
    isGuest,
  };
}
