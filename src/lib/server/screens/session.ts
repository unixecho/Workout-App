import "server-only";
import type { ComponentProps } from "react";
import type { SessionEditorScreen } from "@/components/sessions/SessionEditorScreen";
import { notFound, redirect } from "next/navigation";
import { type EditorExercise, type SwapOption } from "@/components/sessions/SessionEditorScreen";
import { requireProfile } from "@/lib/data";
import { exerciseName } from "@/lib/i18n/exercises";
import { getI18n } from "@/lib/i18n/server";
import { conflictsHard, type ExerciseRow } from "@/lib/plan/exercises";
import { canDo } from "@/lib/plan/gear";
import type { Equipment } from "@/lib/plan/generate";
import { uuid } from "@/lib/validation";

export async function loadSession(dayId: string): Promise<ComponentProps<typeof SessionEditorScreen>> {
  if (!uuid.safeParse(dayId).success) notFound();
  const [{ supabase, profile }, { locale, t }] = await Promise.all([requireProfile(), getI18n()]);
  const [{ data: day }, { data: rows }, { data: library }] = await Promise.all([
    supabase.from("plan_days").select("*").eq("id", dayId).maybeSingle(),
    supabase.from("session_exercises").select("id, exercise_id, is_warmup, is_cooldown, dose_type, sets, reps_min, reps_max, seconds, rest_seconds").eq("plan_day_id", dayId).order("order_index"),
    supabase.from("exercises").select("id, slug, name, muscle_groups, equipment, difficulty, adaptations"),
  ]);
  if (!day) notFound();
  if (day.is_rest_day) redirect("/plan");

  const limits: string[] = profile.limitations ?? [];
  const place = (day.equipment ?? profile.equipment ?? "none") as Equipment;
  const all = (library ?? []) as ExerciseRow[];
  const byId = new Map(all.map((e) => [e.id, e]));
  const possible = all.filter((e) => canDo(e, place, profile.gear ?? []) && !conflictsHard(e, limits));
  const option = (e: ExerciseRow): SwapOption => ({ exerciseId: e.id, name: exerciseName(e, locale), muscles: e.muscle_groups });

  const exercises: EditorExercise[] = [];
  const swapOptions: Record<string, SwapOption[]> = {};
  for (const r of rows ?? []) {
    const ex = byId.get(r.exercise_id);
    if (!ex) continue;
    exercises.push({
      id: r.id, exerciseId: ex.id, name: exerciseName(ex, locale), muscles: ex.muscle_groups, isWarmup: r.is_warmup, isCooldown: r.is_cooldown,
      doseType: r.dose_type as "reps" | "time", sets: r.sets ?? 1, repsMin: r.reps_min, repsMax: r.reps_max, seconds: r.seconds, restSeconds: r.rest_seconds ?? 60,
      warns: limits.some((l) => ex.adaptations?.[l.toLowerCase()]),
    });
    if (r.is_warmup || r.is_cooldown) continue;
    const shared = (e: ExerciseRow) => (e.muscle_groups[0] === ex.muscle_groups[0] ? 2 : 0) + e.muscle_groups.filter((m) => ex.muscle_groups.includes(m)).length;
    swapOptions[r.id] = possible.filter((e) => e.id !== ex.id && !e.muscle_groups.includes("Mobility") && shared(e) > 0).sort((a, b) => shared(b) - shared(a)).slice(0, 12).map(option);
  }
  return {
    dayId: day.id,
    dayName: t.plan.dayLong[day.day_of_week],
    title: day.session_title ? (t.content.dayTitles[day.session_title] ?? day.session_title) : t.stats.workoutFallback,
    usualMinutes: 45,
    initialExercises: exercises,
    warmupOptions: possible.filter((e) => e.muscle_groups.includes("Warmup")).map(option),
    swapOptions,
  };
}
