"use server";

import { redirect } from "next/navigation";
import { generateWeek, type Goal } from "@/lib/plan/generate";
import { buildSession, loadPlannerData } from "@/lib/plan/build";
import { check, getLocalNow, parse, rateLimit, requireUser } from "@/lib/server/guard";
import { presetFor, starterKinds } from "@/lib/coach/fuel";
import { weekStartOf } from "@/lib/time";
import * as v from "@/lib/validation";
import type { z } from "zod";

export type CompleteOnboardingInput = z.input<typeof v.onboarding>;

const PLAN_NAMES: Record<Goal, string> = {
  lose_weight: "Lose Weight Plan",
  build_muscle: "Build Muscle Plan",
  get_stronger: "Get Stronger Plan",
  endurance: "Endurance Plan",
  stay_healthy: "Stay Healthy Plan",
};

/**
 * Saves onboarding, builds the first week and its sessions, and sets up the
 * two starter trackers. Works the same for a guest: they get a generated
 * handle, replaced by one they choose when they create an account.
 */
export async function completeOnboarding(raw: CompleteOnboardingInput): Promise<{ error: "taken" | "failed" }> {
  const { supabase, user, isGuest } = await requireUser();
  const input = parse(v.onboarding, raw);
  await rateLimit(`onboarding:${user.id}`, 10, 3600);
  const now = await getLocalNow();
  const handle = input.handle ?? (isGuest ? `guest_${user.id.replaceAll("-", "").slice(0, 12)}` : null);
  if (!handle) return { error: "failed" };

  const body = { weightKg: input.weightKg, age: input.age, goal: input.goal };
  const core = {
    handle,
    display_name: input.displayName,
    age: input.age,
    height_cm: input.heightCm,
    weight_kg: input.weightKg,
    unit_pref: input.unitPref,
    goal: input.goal,
    target_weight_kg: input.targetWeightKg,
    days_per_week: input.activeDays.filter(Boolean).length,
    weekday_availability: input.activeDays.flatMap((on, i) => (on ? [i] : [])),
    equipment: input.equipment,
    limitations: input.limitations,
  };
  // The plan first and the handle last: `handle` marks onboarding as finished,
  // so a failure half-way leaves the person in onboarding, not in an empty app.
  const data = await loadPlannerData(supabase, user.id);
  const training = { goal: input.goal, equipment: input.equipment, limitations: input.limitations, gear: input.gear, level: input.experience, daysPerWeek: core.days_per_week };
  const week = generateWeek(input.goal, input.activeDays, input.experience).map((day) => ({ day, session: day.isRestDay ? null : buildSession(day, training, data) }));

  const { data: available } = await supabase.rpc("is_handle_available", { check_handle: handle });
  if (available === false) return { error: "taken" };

  const superseded = await supabase.from("plans").update({ status: "superseded" }).eq("user_id", user.id).eq("status", "active");
  check(superseded.error, "old plan");
  const { data: plan, error: planError } = await supabase
    .from("plans").insert({ user_id: user.id, name: PLAN_NAMES[input.goal], week_start_date: weekStartOf(now.date), status: "active" }).select("id").single();
  check(planError, "create plan");
  const { data: days, error: daysError } = await supabase.from("plan_days").insert(
    week.map(({ day, session }) => ({
      plan_id: plan!.id, day_of_week: day.dayOfWeek, is_rest_day: day.isRestDay, session_title: day.sessionTitle,
      focus_muscles: day.focusMuscles, est_duration_min: session?.minutes ?? day.estDurationMin,
    })),
  ).select("id, day_of_week");
  check(daysError, "create plan days");
  const rows = (days ?? []).flatMap((d) => (week[d.day_of_week].session?.exercises ?? []).map((e) => ({ ...e, plan_day_id: d.id })));
  if (rows.length) check((await supabase.from("session_exercises").insert(rows)).error, "fill sessions");

  const { error } = await supabase.from("profiles").update(core).eq("user_id", user.id);
  if (error?.code === "23505") return { error: "taken" };
  check(error, "save profile");

  // Coach data lives in newer columns; never let it block a finished onboarding.
  await Promise.all([
    supabase.from("profiles").update({ why: input.why, gear: input.gear, timezone: now.tz, experience: input.experience, experience_at: new Date().toISOString() }).eq("user_id", user.id),
    supabase.from("fuel_items").insert(starterKinds().map((kind, sort) => {
      const p = presetFor(kind, body);
      return { user_id: user.id, kind, unit: p.unit, daily_target: p.dailyTarget, step: p.step, remind_hours: p.remindHours, sort };
    })),
  ]);
  redirect("/today");
}
