import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSession } from "@/lib/server/guard";
import type { Equipment } from "@/lib/plan/generate";

export interface PlanDay {
  id: string;
  day_of_week: number; // 0 = Monday … 6 = Sunday
  is_rest_day: boolean;
  session_title: string | null;
  focus_muscles: string[];
  est_duration_min: number | null;
  equipment?: Equipment | null;
}

/**
 * Auth + profile gate shared by every app screen: no session or unfinished
 * onboarding → back to /onboarding. Cached, so a layout and its page share it.
 */
export const requireProfile = cache(async () => {
  const { supabase, user } = await getSession();
  if (!user) redirect("/onboarding");
  const { data: profile } = await supabase.from("profiles").select("*").eq("user_id", user.id).single();
  if (!profile?.handle) redirect("/onboarding");
  return { supabase, user, profile, isGuest: user.is_anonymous === true };
});

/** For pages open to everyone: the same data, or null for a visitor. */
export const getViewer = cache(async () => {
  const { supabase, user } = await getSession();
  if (!user) return { supabase, profile: null };
  const { data: profile } = await supabase.from("profiles").select("*").eq("user_id", user.id).maybeSingle();
  return { supabase, profile: profile?.handle ? profile : null };
});

export async function getActivePlan(supabase: SupabaseClient, userId: string) {
  // plan_days(*) rather than a column list: works before and after a migration.
  const { data: plan } = await supabase
    .from("plans").select("id, name, week_start_date, generated_at, plan_days(*)")
    .eq("user_id", userId).eq("status", "active").order("generated_at", { ascending: false }).limit(1).maybeSingle();
  if (!plan) return null;
  const days = (plan.plan_days as PlanDay[]).sort((a, b) => a.day_of_week - b.day_of_week);
  return { id: plan.id, name: plan.name, week_start_date: plan.week_start_date, generated_at: plan.generated_at, days };
}
