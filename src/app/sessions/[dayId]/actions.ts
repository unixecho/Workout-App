"use server";

import { revalidatePath } from "next/cache";
import { estimateMinutes } from "@/lib/plan/exercises";
import { learn } from "@/lib/plan/build";
import { ActionError, check, parse, requireUser } from "@/lib/server/guard";
import * as v from "@/lib/validation";
import type { z } from "zod";

export type DoseUpdate = z.input<typeof v.doseUpdates>[number];

export async function saveSession(planDayId: string, title: string | null, updates: DoseUpdate[], removedIds: string[]) {
  const { supabase, user } = await requireUser();
  const day = parse(v.uuid, planDayId);
  const name = title === null ? null : parse(v.sessionTitle, title);
  const doses = parse(v.doseUpdates, updates);
  const removed = parse(v.uuids, removedIds);

  // Every statement is also pinned to this day: an id from elsewhere matches nothing.
  if (removed.length) {
    const { data: gone, error } = await supabase.from("session_exercises").delete().eq("plan_day_id", day).in("id", removed).select("exercise_id");
    check(error, "remove exercises");
    await Promise.all((gone ?? []).map((g) => learn(supabase, user.id, g.exercise_id, -1)));
  }
  const saved = await Promise.all(doses.map(({ id, ...dose }) => supabase.from("session_exercises").update(dose).eq("id", id).eq("plan_day_id", day)));
  for (const r of saved) check(r.error, "save doses");

  const { data: rows } = await supabase.from("session_exercises").select("dose_type, sets, reps_max, seconds, rest_seconds").eq("plan_day_id", day);
  const { data: done, error } = await supabase.from("plan_days").update({ ...(name ? { session_title: name } : {}), est_duration_min: estimateMinutes(rows ?? []) }).eq("id", day).select("id");
  check(error, "save session");
  if (!done?.length) throw new ActionError("forbidden");
  for (const p of ["/plan", "/today", `/sessions/${day}`]) revalidatePath(p);
}

/**
 * Swap the exercise behind a session row, keeping its dose. The coach takes
 * the hint: the old one is chosen less often from now on, the new one more.
 */
export async function swapExercise(sessionExerciseId: string, newExerciseId: string) {
  const { supabase, user } = await requireUser();
  const row = parse(v.uuid, sessionExerciseId);
  const next = parse(v.uuid, newExerciseId);
  const { data: before } = await supabase.from("session_exercises").select("exercise_id").eq("id", row).maybeSingle();
  if (!before) throw new ActionError("forbidden");
  const { error } = await supabase.from("session_exercises").update({ exercise_id: next }).eq("id", row);
  check(error, "swap exercise");
  if (before.exercise_id !== next) await Promise.all([learn(supabase, user.id, before.exercise_id, -1), learn(supabase, user.id, next, 1)]);
  revalidatePath("/plan");
  revalidatePath("/today");
}
