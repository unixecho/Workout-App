"use server";

import { revalidatePath } from "next/cache";
import { check, parse, rateLimit, requireUser } from "@/lib/server/guard";
import * as v from "@/lib/validation";

export async function addWeighIn(weightKg: number) {
  const { supabase, user } = await requireUser();
  const weight = parse(v.weightKg, weightKg);
  await rateLimit(`weigh:${user.id}`, 30, 86_400);
  const { error } = await supabase.from("weigh_ins").insert({ user_id: user.id, weight_kg: weight });
  check(error, "weigh in");
  await supabase.from("profiles").update({ weight_kg: weight }).eq("user_id", user.id);
  revalidatePath("/stats");
}
