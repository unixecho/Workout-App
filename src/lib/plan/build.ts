import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Equipment, Goal, GeneratedDay } from "./generate";
import { estimateMinutes, selectSessionExercises, type ExerciseRow } from "./exercises";

export interface TrainingProfile {
  goal: Goal;
  equipment: Equipment;
  limitations: string[];
  gear: string[];
}

/** The library plus what this person's swaps and picks taught the coach. */
export async function loadPlannerData(supabase: SupabaseClient, userId: string) {
  const [{ data: library }, { data: prefs }] = await Promise.all([
    supabase.from("exercises").select("id, slug, name, muscle_groups, equipment, difficulty, adaptations"),
    supabase.from("exercise_prefs").select("exercise_id, score").eq("user_id", userId),
  ]);
  return {
    library: (library ?? []) as ExerciseRow[],
    taste: new Map((prefs ?? []).map((p) => [p.exercise_id as string, p.score as number])),
  };
}
export type PlannerData = Awaited<ReturnType<typeof loadPlannerData>>;

/** The exercises and an honest duration for one day, wherever it is trained. */
export function buildSession(day: Pick<GeneratedDay, "focusMuscles">, profile: TrainingProfile, data: PlannerData, place?: Equipment | null) {
  const exercises = selectSessionExercises(
    day.focusMuscles, profile.goal, place ?? profile.equipment, profile.limitations, data.library, data.taste, profile.gear,
  );
  return { exercises, minutes: exercises.length ? estimateMinutes(exercises) : null };
}

/** Moves an exercise's learned score. Never fails the action it rides on. */
export async function learn(supabase: SupabaseClient, userId: string, exerciseId: string, delta: 1 | -1) {
  const { data } = await supabase.from("exercise_prefs").select("score").eq("user_id", userId).eq("exercise_id", exerciseId).maybeSingle();
  const score = Math.max(-5, Math.min(5, (data?.score ?? 0) + delta));
  await supabase.from("exercise_prefs").upsert({ user_id: userId, exercise_id: exerciseId, score, updated_at: new Date().toISOString() });
}
