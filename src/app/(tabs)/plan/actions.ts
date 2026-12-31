"use server";

import { revalidatePath } from "next/cache";
import { generateWeek, type Equipment, type Goal } from "@/lib/plan/generate";
import { buildSession, loadPlannerData } from "@/lib/plan/build";
import { ActionError, check, getLocalNow, parse, rateLimit, requireUser } from "@/lib/server/guard";
import { startOfLocalDay, weekStartOf } from "@/lib/time";
import * as v from "@/lib/validation";

/**
 * Regenerate the active plan (FD §4). `plan_days` is one recurring weekly
 * template, projected onto every week.
 *   full = false → only today onward, so a mid-week reshuffle keeps the past.
 *   full = true  → every weekday slot (after an availability change).
 * A day already completed this week is never touched.
 */
export async function regenerateWeek(full = false) {
  const { supabase, user } = await requireUser();
  await rateLimit(`regenerate:${user.id}`, 20, 3600);
  const now = await getLocalNow();

  const [{ data: profile }, { data: plan }, data] = await Promise.all([
    supabase.from("profiles").select("*").eq("user_id", user.id).single(),
    supabase.from("plans").select("id, plan_days(id, day_of_week, equipment)").eq("user_id", user.id).eq("status", "active").order("generated_at", { ascending: false }).limit(1).maybeSingle(),
    loadPlannerData(supabase, user.id),
  ]);
  if (!profile?.goal || !plan) throw new ActionError("failed");

  const { data: doneLogs } = await supabase
    .from("workout_logs").select("plan_day_id").eq("user_id", user.id).eq("status", "complete")
    .gte("completed_at", startOfLocalDay(weekStartOf(now.date), now.tz).toISOString());
  const completed = new Set((doneLogs ?? []).map((l) => l.plan_day_id));

  const fresh = generateWeek(profile.goal as Goal, Array.from({ length: 7 }, (_, i) => (profile.weekday_availability ?? []).includes(i)));
  const training = { goal: profile.goal as Goal, equipment: profile.equipment as Equipment, limitations: profile.limitations ?? [], gear: profile.gear ?? [] };
  const days = (plan.plan_days as { id: string; day_of_week: number; equipment: Equipment | null }[])
    .filter((d) => (full || d.day_of_week >= now.weekday) && !completed.has(d.id));

  const rows = days.flatMap((d) => {
    const gen = fresh[d.day_of_week];
    return gen.isRestDay ? [] : buildSession(gen, training, data, d.equipment).exercises.map((e) => ({ ...e, plan_day_id: d.id }));
  });
  const { error } = await supabase.from("session_exercises").delete().in("plan_day_id", days.map((d) => d.id));
  check(error, "clear sessions");
  const results = await Promise.all([
    ...days.map((d) => {
      const gen = fresh[d.day_of_week];
      return supabase.from("plan_days").update({
        is_rest_day: gen.isRestDay, session_title: gen.sessionTitle, focus_muscles: gen.focusMuscles,
        est_duration_min: gen.isRestDay ? null : (buildSession(gen, training, data, d.equipment).minutes ?? gen.estDurationMin),
      }).eq("id", d.id);
    }),
    ...(rows.length ? [supabase.from("session_exercises").insert(rows)] : []),
  ]);
  for (const r of results) check(r.error, "regenerate");
  revalidatePath("/plan");
  revalidatePath("/today");
}

/** Convert one day to a rest day (FD §4 ⋯ menu). */
export async function convertToRestDay(planDayId: string) {
  const { supabase } = await requireUser();
  const id = parse(v.uuid, planDayId);
  const { data, error } = await supabase.from("plan_days")
    .update({ is_rest_day: true, session_title: null, focus_muscles: [], est_duration_min: null }).eq("id", id).select("id");
  check(error, "rest day");
  if (!data?.length) throw new ActionError("forbidden");
  await supabase.from("session_exercises").delete().eq("plan_day_id", id);
  revalidatePath("/plan");
  revalidatePath("/today");
}

/**
 * "I'm somewhere else today": rebuild one day's exercises for another place
 * (hotel room, park, gym) without changing the usual one.
 */
export async function trainElsewhere(planDayId: string, place: string) {
  const { supabase, user } = await requireUser();
  const id = parse(v.uuid, planDayId);
  const equipment = parse(v.equipment, place);
  await rateLimit(`place:${user.id}`, 40, 3600);
  const [{ data: day }, { data: profile }, data, { data: open }] = await Promise.all([
    supabase.from("plan_days").select("id, is_rest_day, focus_muscles").eq("id", id).maybeSingle(),
    supabase.from("profiles").select("*").eq("user_id", user.id).single(),
    loadPlannerData(supabase, user.id),
    supabase.from("workout_logs").select("id, exercise_logs(id)").eq("user_id", user.id).eq("plan_day_id", id).eq("status", "in_progress"),
  ]);
  if (!day || day.is_rest_day || !profile?.goal) throw new ActionError("forbidden");
  // Mid-workout the list must not change under the person's hands.
  if (open?.some((l) => (l.exercise_logs as unknown[]).length > 0)) throw new ActionError("forbidden");
  const session = buildSession(
    { focusMuscles: day.focus_muscles },
    { goal: profile.goal as Goal, equipment: profile.equipment as Equipment, limitations: profile.limitations ?? [], gear: profile.gear ?? [] },
    data, equipment,
  );
  if (!session.exercises.length) throw new ActionError("failed");
  await supabase.from("session_exercises").delete().eq("plan_day_id", id);
  const { error } = await supabase.from("session_exercises").insert(session.exercises.map((e) => ({ ...e, plan_day_id: id })));
  check(error, "train elsewhere");
  await supabase.from("plan_days").update({ equipment: equipment === profile.equipment ? null : equipment, est_duration_min: session.minutes }).eq("id", id);
  revalidatePath("/plan");
  revalidatePath("/today");
  revalidatePath(`/workout/${id}`);
}
