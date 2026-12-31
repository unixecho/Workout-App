import { TodayScreen, type WeekTileState } from "@/components/today/TodayScreen";
import { coachLine, planDay } from "@/lib/coach/nudges";
import { getActivePlan, requireProfile } from "@/lib/data";
import { feedItemFrom, type ActivityEventRow } from "@/lib/feed";
import { formatDate } from "@/lib/i18n/format";
import { getI18n } from "@/lib/i18n/server";
import { coachContext, getFuel } from "@/lib/server/coach";
import { getLocalNow } from "@/lib/server/guard";
import { addDays, localNow, startOfLocalDay, weekStartOf } from "@/lib/time";

const MILESTONES = [[1, "first_rep"], [10, "10_workouts"], [50, "50_workouts"], [100, "100_workouts"]] as const;

export default async function TodayPage() {
  const [{ supabase, user, profile, isGuest }, { locale, t }, now] = await Promise.all([requireProfile(), getI18n(), getLocalNow()]);
  const weekStart = weekStartOf(now.date);

  const [plan, { data: weekLogs }, { data: streak }, { data: last, count: sessions }, { data: feed }, fuel, { data: prefs }] = await Promise.all([
    getActivePlan(supabase, user.id),
    supabase.from("workout_logs").select("id, plan_day_id, status, duration_seconds, started_at").eq("user_id", user.id).gte("started_at", startOfLocalDay(weekStart, now.tz).toISOString()),
    supabase.from("streaks").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("workout_logs").select("started_at", { count: "exact" }).eq("user_id", user.id).eq("status", "complete").order("started_at", { ascending: false }).limit(1),
    supabase.from("feed_entries").select("event_id, created_at, activity_events(id, user_id, type, payload)").eq("recipient_id", user.id).order("created_at", { ascending: false }).limit(3),
    getFuel(supabase, user.id, now.date),
    supabase.from("notification_prefs").select("*").eq("user_id", user.id).maybeSingle(),
  ]);

  const day = plan?.days.find((d) => d.day_of_week === now.weekday) ?? null;
  const log = weekLogs?.find((l) => l.plan_day_id === day?.id && l.status !== "abandoned") ?? null;
  const [{ count: total }, { count: done }] = await Promise.all([
    day && !day.is_rest_day ? supabase.from("session_exercises").select("id", { count: "exact", head: true }).eq("plan_day_id", day.id).eq("is_optional", false) : Promise.resolve({ count: 0 }),
    log ? supabase.from("exercise_logs").select("id", { count: "exact", head: true }).eq("workout_log_id", log.id).eq("removed", false) : Promise.resolve({ count: 0 }),
  ]);

  const state = log?.status === "complete" ? "done" : log ? "open" : "todo";
  // A later session that is already done is not "next".
  const ahead = (plan?.days ?? []).map((d) => (d.day_of_week > now.weekday && weekLogs?.some((l) => l.plan_day_id === d.id && l.status === "complete") ? { ...d, is_rest_day: true } : d));
  const context = coachContext({ profile, prefs, streak, days: ahead, todayState: state, lastWorkout: last?.[0] ? localNow(now.tz, new Date(last[0].started_at)).date : null, fuel }, locale, now);
  // Days before someone joined were never theirs to miss.
  const joined = localNow(now.tz, new Date(user.created_at)).date;
  const tiles: WeekTileState[] = Array.from({ length: 7 }, (_, i) => {
    const d = plan?.days.find((x) => x.day_of_week === i);
    if (weekLogs?.some((l) => l.plan_day_id === d?.id && l.status === "complete")) return "completed";
    if (!d || d.is_rest_day || (i < now.weekday && addDays(weekStart, i) < joined)) return "rest";
    return i === now.weekday ? "today" : i < now.weekday ? "missed" : "upcoming";
  });
  // Nobody who opens the app ready to train should find only "rest day".
  const open = (plan?.days ?? []).filter((d) => !d.is_rest_day && !weekLogs?.some((l) => l.plan_day_id === d.id && l.status === "complete")).sort((a, b) => a.day_of_week - b.day_of_week);
  const trainedToday = last?.[0] ? localNow(now.tz, new Date(last[0].started_at)).date === now.date : false;
  const extra = !trainedToday && (!day || day.is_rest_day) ? (open.find((d) => d.day_of_week > now.weekday) ?? open[0] ?? null) : null;
  const next = MILESTONES.find(([at]) => (sessions ?? 0) < at);

  return (
    <TodayScreen
      name={(profile.display_name ?? t.today.fallbackName).split(" ")[0]}
      dateLabel={formatDate(locale, `${now.date}T12:00:00Z`, { weekday: "long", month: "long", day: "numeric" })}
      streak={context.streak}
      coach={coachLine(context, now.hour)}
      why={profile.why ?? null}
      reminders={planDay(context)}
      day={day}
      state={state}
      extra={extra}
      minutes={log?.duration_seconds ? Math.round(log.duration_seconds / 60) : null}
      exercisesDone={done ?? 0}
      exercisesTotal={total ?? 0}
      weekTiles={tiles}
      weekNumbers={Array.from({ length: 7 }, (_, i) => Number(addDays(weekStart, i).slice(8)))}
      todayIdx={now.weekday}
      hour={now.hour}
      place={day?.equipment ?? profile.equipment ?? "none"}
      fuel={fuel}
      badge={next ? { name: t.content.badges[next[1]] ?? next[1], toGo: next[0] - (sessions ?? 0), frac: (sessions ?? 0) / next[0] } : null}
      feed={(feed ?? []).map((f) => {
        const item = feedItemFrom(f.event_id, f.created_at, f.activity_events as unknown as ActivityEventRow, user.id, locale);
        return { id: f.event_id, name: item.name, text: item.text, when: item.when };
      })}
      guestPrompt={isGuest && (sessions ?? 0) > 0}
      isGuest={isGuest}
      hasTrained={(sessions ?? 0) > 0}
    />
  );
}
