"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { ActionError, check, parse, rateLimit, requireUser } from "@/lib/server/guard";
import * as v from "@/lib/validation";

async function saveProfile(fields: Record<string, unknown>, ...paths: string[]) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("profiles").update(fields).eq("user_id", user.id);
  check(error, "save profile");
  for (const p of ["/profile", ...paths]) revalidatePath(p);
}

export async function updateBodyStats(age: number | null, heightCm: number | null, weightKg: number | null) {
  await saveProfile({ age: parse(v.age, age), height_cm: parse(v.heightCm, heightCm), weight_kg: parse(v.weightKg.nullable(), weightKg) }, "/stats");
}

/** Training-affecting settings (FD §10). The UI offers to rebuild the week afterwards. */
export async function updateTraining(fields: { goal?: string; weekdayAvailability?: number[]; equipment?: string; gear?: string[]; limitations?: string[]; experience?: string }) {
  const update: Record<string, unknown> = {};
  if (fields.goal !== undefined) update.goal = parse(v.goal, fields.goal);
  if (fields.equipment !== undefined) update.equipment = parse(v.equipment, fields.equipment);
  if (fields.gear !== undefined) update.gear = parse(v.gear, fields.gear);
  if (fields.limitations !== undefined) update.limitations = parse(v.limitations, fields.limitations);
  // The date counts workouts since this answer, for the next offer.
  if (fields.experience !== undefined) Object.assign(update, { experience: parse(v.experience, fields.experience), experience_at: new Date().toISOString() });
  if (fields.weekdayAvailability !== undefined) {
    const days = parse(v.weekdays, fields.weekdayAvailability);
    update.weekday_availability = days;
    update.days_per_week = days.length;
  }
  if (Object.keys(update).length) await saveProfile(update, "/today");
}

export async function updateUnits(pref: "metric" | "imperial") {
  await saveProfile({ unit_pref: parse(v.units, pref) });
}

export async function updateVisibility(visibility: "friends" | "private") {
  await saveProfile({ activity_visibility: parse(v.visibility, visibility) });
}

/** Coach settings: tone, the person's own "why", quiet hours, reminder time. */
export async function updateCoach(fields: { tone?: string; why?: string | null; quietStart?: number; quietEnd?: number; reminderHour?: number }) {
  const c = parse(v.coachSettings, fields);
  const { supabase, user } = await requireUser();
  const update: Record<string, unknown> = {};
  if (c.tone !== undefined) update.coach_tone = c.tone;
  if (c.why !== undefined) update.why = c.why;
  if (c.quietStart !== undefined) update.quiet_start = c.quietStart;
  if (c.quietEnd !== undefined) update.quiet_end = c.quietEnd;
  if (c.reminderHour !== undefined) {
    const { error } = await supabase.from("notification_prefs").update({ workout_reminder_time: `${String(c.reminderHour).padStart(2, "0")}:00` }).eq("user_id", user.id);
    check(error, "reminder time");
  }
  if (Object.keys(update).length) await saveProfile(update, "/today");
  else revalidatePath("/profile");
}

const PREF_KEYS = ["friend_activity_enabled", "badge_earned_enabled", "workout_reminder_enabled", "streak_risk_enabled", "fuel_enabled"] as const;
export async function updateNotificationPref(key: (typeof PREF_KEYS)[number], value: boolean) {
  const { supabase, user } = await requireUser();
  // The key becomes a column name, so it is matched against the list, never passed through.
  if (!PREF_KEYS.includes(key)) throw new ActionError("invalid");
  const { error } = await supabase.from("notification_prefs").update({ [key]: value === true }).eq("user_id", user.id);
  check(error, "notification pref");
  revalidatePath("/profile");
}

/** Name and handle: also the last step when a guest becomes a member. */
export async function updateIdentity(displayName: string, handle: string): Promise<{ ok: true } | { ok: false; reason: "taken" | "invalid" }> {
  const { supabase, user } = await requireUser();
  await rateLimit(`identity:${user.id}`, 20, 3600);
  const name = v.displayName.safeParse(displayName);
  const next = v.handle.safeParse(handle);
  if (!name.success || !next.success) return { ok: false, reason: "invalid" };
  const { error } = await supabase.from("profiles").update({ display_name: name.data, handle: next.data }).eq("user_id", user.id);
  if (error?.code === "23505") return { ok: false, reason: "taken" };
  check(error, "identity");
  revalidatePath("/profile");
  return { ok: true };
}

/**
 * Irreversible deletion (FD §10). The person types their handle first; a guest
 * types nothing because the sheet's button is the confirmation. Deleting the
 * auth user cascades through every owned table.
 */
export async function deleteAccount(confirmHandle: string) {
  const { supabase, user, isGuest } = await requireUser();
  const { data: profile } = await supabase.from("profiles").select("handle").eq("user_id", user.id).single();
  if (!isGuest && (!profile?.handle || profile.handle !== String(confirmHandle).toLowerCase().trim())) throw new ActionError("invalid");
  const { error } = await createAdminClient().auth.admin.deleteUser(user.id);
  check(error, "delete account");
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  redirect("/");
}
