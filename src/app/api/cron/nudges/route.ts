import { NextResponse } from "next/server";
import { planDay } from "@/lib/coach/nudges";
import type { PlanDay } from "@/lib/data";
import type { Locale } from "@/lib/i18n";
import { pushTo } from "@/lib/push/send";
import { coachContext, toFuelItems, type CoachRows } from "@/lib/server/coach";
import { bearerMatches } from "@/lib/server/http";
import { createAdminClient } from "@/lib/supabase/admin";
import { localNow, safeTimeZone } from "@/lib/time";

export const maxDuration = 60;

/**
 * Every 15 minutes (migration 0020): works out what the coach would say to
 * each person this hour, in their time zone, and sends it to their browsers.
 * nudge_log makes a second run in the same hour silent.
 */
export async function POST(request: Request) {
  const admin = createAdminClient();
  const authorization = request.headers.get("authorization");
  let allowed = bearerMatches(authorization, process.env.CRON_SECRET);
  if (!allowed && authorization?.startsWith("Bearer ")) allowed = (await admin.rpc("verify_cron_secret", { p_secret: authorization.slice(7) })).data === true;
  if (!allowed) return NextResponse.json({ error: "forbidden" }, { status: 401 });

  const { data: subscribers, error } = await admin.from("push_subscriptions").select("user_id, locale").limit(5000);
  if (error) { console.error("[nudges]", error.message); return NextResponse.json({ error: "failed" }, { status: 500 }); }
  const locales = new Map((subscribers ?? []).map((s) => [s.user_id as string, s.locale as Locale]));
  const ids = [...locales.keys()];
  let sent = 0;
  for (let i = 0; i < ids.length; i += 100) sent += await sendBatch(admin, ids.slice(i, i + 100), locales);
  if (new Date().getUTCHours() === 2) await admin.rpc("purge_stale");
  return NextResponse.json({ ok: true, people: ids.length, sent });
}

async function sendBatch(admin: ReturnType<typeof createAdminClient>, ids: string[], locales: Map<string, Locale>): Promise<number> {
  const since = new Date(Date.now() - 45 * 86_400_000).toISOString();
  const recent = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
  const [profiles, prefs, streaks, plans, logs, items, fuel] = (await Promise.all([
    admin.from("profiles").select("*").in("user_id", ids),
    admin.from("notification_prefs").select("*").in("user_id", ids),
    admin.from("streaks").select("*").in("user_id", ids),
    admin.from("plans").select("user_id, plan_days(*)").in("user_id", ids).eq("status", "active").order("generated_at"),
    admin.from("workout_logs").select("user_id, status, started_at").in("user_id", ids).gte("started_at", since).order("started_at").limit(5000),
    admin.from("fuel_items").select("*").in("user_id", ids).eq("archived", false).order("sort"),
    admin.from("fuel_logs").select("user_id, item_id, amount, local_date").in("user_id", ids).gte("local_date", recent).limit(5000),
  ])).map((r) => (r.data ?? []) as Record<string, unknown>[]);
  const of = (rows: Record<string, unknown>[], id: string) => rows.filter((r) => r.user_id === id);

  const jobs = ids.map(async (id) => {
    const profile = of(profiles, id)[0];
    if (!profile?.handle) return 0;
    const tz = safeTimeZone(profile.timezone as string);
    const now = localNow(tz);
    const workouts = of(logs, id).map((l) => ({ status: l.status as string, date: localNow(tz, new Date(l.started_at as string)).date }));
    const today = workouts.filter((w) => w.date === now.date);
    const context = coachContext({
      profile: profile as CoachRows["profile"], prefs: (of(prefs, id)[0] ?? null) as CoachRows["prefs"], streak: (of(streaks, id)[0] ?? null) as CoachRows["streak"],
      days: ((of(plans, id).at(-1)?.plan_days ?? []) as PlanDay[]),
      todayState: today.some((w) => w.status === "complete") ? "done" : today.length ? "open" : "todo",
      lastWorkout: workouts.filter((w) => w.status === "complete").at(-1)?.date ?? null,
      fuel: toFuelItems(of(items, id) as never, of(fuel, id).filter((f) => f.local_date === now.date) as never),
    }, locales.get(id) ?? "en", now);
    let count = 0;
    for (const nudge of planDay(context).filter((n) => n.hour === now.hour)) {
      // Claim first, send second: if two runs overlap only one wins the row.
      const { data: claimed } = await admin.from("nudge_log").upsert({ user_id: id, local_date: now.date, key: nudge.key }, { onConflict: "user_id,local_date,key", ignoreDuplicates: true }).select("key");
      if (claimed?.length) count += await pushTo(id, () => ({ title: nudge.title, body: nudge.body, url: nudge.url, tag: nudge.kind }));
    }
    return count;
  });
  return (await Promise.all(jobs.map((j) => j.catch((e) => { console.error("[nudges]", e instanceof Error ? e.message : e); return 0; })))).reduce((a, b) => a + b, 0);
}
