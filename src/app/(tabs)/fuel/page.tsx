import { FuelScreen } from "@/components/fuel/FuelScreen";
import { requireProfile } from "@/lib/data";
import { getFuel } from "@/lib/server/coach";
import { getLocalNow } from "@/lib/server/guard";
import { addDays } from "@/lib/time";

export default async function FuelPage() {
  const [{ supabase, user, profile }, now] = await Promise.all([requireProfile(), getLocalNow()]);
  const from = addDays(now.date, -6);
  const [items, { data: week }] = await Promise.all([
    getFuel(supabase, user.id, now.date),
    supabase.from("fuel_logs").select("item_id, amount, local_date").eq("user_id", user.id).gte("local_date", from).lte("local_date", now.date).limit(1500),
  ]);
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const history = Object.fromEntries(items.map((item) => [item.id, days.map((d) => (week ?? []).filter((l) => l.item_id === item.id && l.local_date === d).reduce((n, l) => n + Number(l.amount), 0))]));
  return <FuelScreen items={items} days={days} history={history} name={profile.display_name ?? ""} body={{ weightKg: profile.weight_kg ? Number(profile.weight_kg) : null, age: profile.age ?? null, goal: profile.goal ?? null }} />;
}
