import "server-only";
import type { ComponentProps } from "react";
import type { ProfileScreen } from "@/components/profile/ProfileScreen";
import { requireProfile } from "@/lib/data";
import { formatDate } from "@/lib/i18n/format";
import { getLocale } from "@/lib/i18n/server";
import { getLocalNow } from "@/lib/server/guard";
import { asLevel } from "@/lib/plan/level";
import { liveStreak } from "@/lib/streak";
import { createAdminClient } from "@/lib/supabase/admin";
import type { UnitPref } from "@/lib/units";
import type { Tone } from "@/lib/validation";

export async function loadProfile(): Promise<ComponentProps<typeof ProfileScreen>> {
  const [{ supabase, user, profile, isGuest }, locale, now] = await Promise.all([requireProfile(), getLocale(), getLocalNow()]);
  const [{ data: streak }, { count: workouts }, { count: badges }, { data: prefs }, { data: blocks }] = await Promise.all([
    supabase.from("streaks").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("workout_logs").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "complete"),
    supabase.from("user_badges").select("badge_id", { count: "exact", head: true }).eq("user_id", user.id).not("earned_at", "is", null),
    supabase.from("notification_prefs").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("user_blocks").select("blocked_id").eq("blocker_id", user.id),
  ]);
  // Names of blocked people are hidden from this person by the database rules, so
  // the server looks up exactly the ones on their own list.
  const ids = (blocks ?? []).map((b) => b.blocked_id as string);
  const { data: blocked } = ids.length ? await createAdminClient().from("profiles").select("user_id, display_name, handle").in("user_id", ids) : { data: [] };

  return {
    isGuest,
    displayName: profile.display_name ?? "",
    handle: profile.handle ?? "",
    email: user.email ?? "",
    joined: formatDate(locale, profile.created_at, { month: "long", year: "numeric" }),
    stats: {
        streak: liveStreak({ current: streak?.current_streak ?? 0, longest: streak?.longest_streak ?? 0, freezes: streak?.freeze_count ?? 0, last: streak?.last_credited_date ?? null }, now.date, profile.weekday_availability ?? []),
        badges: badges ?? 0, workouts: workouts ?? 0,
      },
    body: { age: profile.age, heightCm: profile.height_cm ? Number(profile.height_cm) : null, weightKg: profile.weight_kg ? Number(profile.weight_kg) : null },
    unit: (profile.unit_pref ?? "metric") as UnitPref,
    goal: profile.goal ?? "stay_healthy",
    level: asLevel(profile.experience),
    days: profile.weekday_availability ?? [],
    place: profile.equipment ?? "none",
    gear: profile.gear ?? [],
    limitations: profile.limitations ?? [],
    coach: { tone: (profile.coach_tone ?? "coach") as Tone, why: profile.why ?? "", quietStart: profile.quiet_start ?? 22, quietEnd: profile.quiet_end ?? 8, reminderHour: Number(String(prefs?.workout_reminder_time ?? "17:00").slice(0, 2)) },
    notif: {
        workout_reminder_enabled: prefs?.workout_reminder_enabled ?? true, streak_risk_enabled: prefs?.streak_risk_enabled ?? true, fuel_enabled: prefs?.fuel_enabled ?? true,
        friend_activity_enabled: prefs?.friend_activity_enabled ?? true, badge_earned_enabled: prefs?.badge_earned_enabled ?? true,
      },
    visibility: (profile.activity_visibility ?? "friends") as "friends" | "private",
    blocked: (blocked ?? []).map((b) => ({ id: b.user_id, name: b.display_name ?? b.handle })),
  };
}
