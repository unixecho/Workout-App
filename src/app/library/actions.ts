"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { TIMED_SLUGS } from "@/lib/plan/exercises";
import { learn } from "@/lib/plan/build";
import { ActionError, check, parse, requireUser } from "@/lib/server/guard";
import * as v from "@/lib/validation";

/** Picker mode: append an exercise to a session, then return to the editor. */
export async function addToSession(planDayId: string, exerciseId: string) {
  const { supabase, user } = await requireUser();
  const day = parse(v.uuid, planDayId);
  const exercise = parse(v.uuid, exerciseId);

  const [{ data: rows }, { data: ex }, { data: mine }] = await Promise.all([
    supabase.from("session_exercises").select("order_index").eq("plan_day_id", day).order("order_index", { ascending: false }),
    supabase.from("exercises").select("slug").eq("id", exercise).maybeSingle(),
    supabase.from("plan_days").select("id").eq("id", day).maybeSingle(),
  ]);
  if (!ex || !mine) throw new ActionError("forbidden");
  if ((rows?.length ?? 0) >= 40) throw new ActionError("invalid");
  const timed = TIMED_SLUGS.has(ex.slug);

  const { error } = await supabase.from("session_exercises").insert({
    plan_day_id: day, exercise_id: exercise, order_index: (rows?.[0]?.order_index ?? 0) + 1,
    dose_type: timed ? "time" : "reps", sets: 3, reps_min: timed ? null : 8, reps_max: timed ? null : 12, seconds: timed ? 30 : null, rest_seconds: 75,
  });
  check(error, "add exercise");
  await learn(supabase, user.id, exercise, 1);
  revalidatePath(`/sessions/${day}`);
  redirect(`/sessions/${day}`);
}
