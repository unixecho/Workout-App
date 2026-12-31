"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { check, getLocalNow, parse, requireUser } from "@/lib/server/guard";
import * as v from "@/lib/validation";

const refresh = () => { revalidatePath("/fuel"); revalidatePath("/today"); };

/** Adds to today (in the person's own time zone). RLS checks the item is theirs. */
export async function logFuel(itemId: string, amount: number) {
  const { supabase, user } = await requireUser();
  const { date } = await getLocalNow();
  const { error } = await supabase.from("fuel_logs").insert({ user_id: user.id, item_id: parse(v.uuid, itemId), amount: parse(v.fuelAmount, amount), local_date: date });
  check(error, "log fuel");
  refresh();
}

/** Takes back the latest entry of today. */
export async function undoFuel(itemId: string) {
  const { supabase, user } = await requireUser();
  const { date } = await getLocalNow();
  const { data } = await supabase.from("fuel_logs").select("id").eq("user_id", user.id).eq("item_id", parse(v.uuid, itemId)).eq("local_date", date).order("logged_at", { ascending: false }).limit(1).maybeSingle();
  if (!data) return;
  const { error } = await supabase.from("fuel_logs").delete().eq("id", data.id);
  check(error, "undo fuel");
  refresh();
}

export async function saveFuelItem(id: string | null, input: z.input<typeof v.fuelItem>) {
  const { supabase, user } = await requireUser();
  const i = parse(v.fuelItem, input);
  const row = { kind: i.kind, name: i.name, unit: i.unit, daily_target: i.dailyTarget, step: i.step, remind_hours: i.remindHours };
  const { error } = id
    ? await supabase.from("fuel_items").update(row).eq("id", parse(v.uuid, id)).eq("user_id", user.id)
    : await supabase.from("fuel_items").insert({ ...row, user_id: user.id, sort: v.FUEL_KINDS.indexOf(i.kind) });
  check(error, "save fuel item");
  refresh();
}

/** Stops tracking. What was logged stays in the history. */
export async function removeFuelItem(id: string) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("fuel_items").update({ archived: true }).eq("id", parse(v.uuid, id)).eq("user_id", user.id);
  check(error, "remove fuel item");
  refresh();
}
