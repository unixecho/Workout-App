import "server-only";
import type { ComponentProps } from "react";
import type { PlanScreen } from "@/components/plan/PlanScreen";
import { getActivePlan, requireProfile } from "@/lib/data";
import { getI18n } from "@/lib/i18n/server";
import { getLocalNow } from "@/lib/server/guard";
import { localNow, weekStartOf } from "@/lib/time";

export async function loadPlan(): Promise<ComponentProps<typeof PlanScreen>> {
  const [{ supabase, user, profile }, { t }, now] = await Promise.all([requireProfile(), getI18n(), getLocalNow()]);
  const [plan, { data: logs }] = await Promise.all([
    getActivePlan(supabase, user.id),
    supabase.from("workout_logs").select("plan_day_id, started_at").eq("user_id", user.id).eq("status", "complete").order("started_at", { ascending: false }).limit(1000),
  ]);
  const done = (logs ?? []).map((l) => ({ day: l.plan_day_id as string, date: localNow(now.tz, new Date(l.started_at)).date }));
  const weekStart = weekStartOf(now.date);
  return {
    planName: plan?.name ? (t.content.planNames[plan.name] ?? plan.name) : t.plan.myPlan,
    days: plan?.days ?? [],
    today: now.date,
    completedDayIds: done.filter((l) => l.date >= weekStart).map((l) => l.day),
    completedDates: [...new Set(done.map((l) => l.date))],
    place: profile.equipment ?? "none",
    name: profile.display_name ?? "",
  };
}
