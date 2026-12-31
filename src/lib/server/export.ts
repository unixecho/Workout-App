import "server-only";
import { rateLimit, requireUser } from "@/lib/server/guard";

const TABLES = ["profiles", "notification_prefs", "streaks", "user_badges", "weigh_ins", "exercise_prefs", "fuel_items", "fuel_logs", "user_blocks"] as const;

/** Everything we hold about the person who asks. Read with their own rights, not the server's. */
export async function exportData() {
  const { supabase, user } = await requireUser();
  await rateLimit(`export:${user.id}`, 5, 3600);
  const owner = (table: string) => (table === "user_blocks" ? "blocker_id" : "user_id");
  const [plans, workouts, friends, ...rows] = await Promise.all([
    supabase.from("plans").select("*, plan_days(*, session_exercises(*, exercises(slug, name)))").eq("user_id", user.id),
    supabase.from("workout_logs").select("*, exercise_logs(*, exercises(slug, name))").eq("user_id", user.id).order("started_at").limit(5000),
    supabase.from("friendships").select("*").or(`user_a.eq.${user.id},user_b.eq.${user.id}`),
    ...TABLES.map((t) => supabase.from(t).select("*").eq(owner(t), user.id).limit(10000)),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    account: { id: user.id, email: user.email ?? null, createdAt: user.created_at, guest: user.is_anonymous === true },
    ...Object.fromEntries(TABLES.map((t, i) => [t, rows[i].data ?? []])), plans: plans.data ?? [], workouts: workouts.data ?? [], friendships: friends.data ?? [],
  };
}
