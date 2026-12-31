import "server-only";
import { notFound } from "next/navigation";
import { cache, type ComponentProps } from "react";
import type { LibraryBrowse, LibraryItem } from "@/components/library/LibraryBrowse";
import type { LibraryDetail } from "@/components/library/LibraryDetail";
import { getViewer } from "@/lib/data";
import { cueSteps, exerciseCue, exerciseName, sentence } from "@/lib/i18n/exercises";
import { getI18n } from "@/lib/i18n/server";
import { adaptationNote, conflictsHard, type ExerciseRow } from "@/lib/plan/exercises";
import { check } from "@/lib/server/guard";
import { canDo } from "@/lib/plan/gear";
import type { Equipment } from "@/lib/plan/generate";
import { uuid } from "@/lib/validation";

type FullRow = ExerciseRow & { demo_keyframes: { pattern?: string } | null; form_cues: string | null; common_mistakes: string[] | null };
type Profile = Awaited<ReturnType<typeof getViewer>>["profile"];
/** The day a picked exercise goes to, or null when only looking around. */
const pickFor = (profile: Profile, pick?: string | null) => { const day = uuid.safeParse(pick); return profile && day.success ? day.data : null; };

const detail = (ex: FullRow, profile: Profile, locale: Awaited<ReturnType<typeof getI18n>>["locale"]): ComponentProps<typeof LibraryDetail>["exercise"] => ({
  id: ex.id, slug: ex.slug, name: exerciseName(ex, locale), muscles: ex.muscle_groups, equipment: ex.equipment, difficulty: ex.difficulty,
  pattern: ex.demo_keyframes?.pattern ?? "squat",
  cues: cueSteps(exerciseCue(ex, locale)),
  mistakes: ex.common_mistakes ?? [],
  mistakesShown: (ex.common_mistakes ?? []).map((m) => sentence(m, locale)),
  adaptation: sentence(adaptationNote(ex, profile?.limitations ?? []), locale),
});

export async function loadLibrary(pick?: string | null): Promise<ComponentProps<typeof LibraryBrowse>> {
  const [{ supabase, profile }, { locale }] = await Promise.all([getViewer(), getI18n()]);
  const { data, error } = await supabase.from("exercises").select("id, slug, name, muscle_groups, equipment, difficulty, demo_keyframes, adaptations").order("name");
  check(error, "library"); // "nothing here" would be a lie when the database is down
  const limits: string[] = profile?.limitations ?? [];
  const items: LibraryItem[] = ((data ?? []) as FullRow[]).map((e) => ({
    slug: e.slug, name: exerciseName(e, locale), english: e.name, muscles: e.muscle_groups, equipment: e.equipment, difficulty: e.difficulty,
    pattern: e.demo_keyframes?.pattern ?? "squat",
    warns: limits.some((l) => e.adaptations?.[l.toLowerCase()]),
    fits: canDo(e, (profile?.equipment ?? "full_gym") as Equipment, profile?.gear ?? []) && !conflictsHard(e, limits),
  })).sort((a, b) => a.name.localeCompare(b.name, locale));
  return { items, pickDayId: pickFor(profile, pick), visitor: !profile };
}

export const getExercise = cache(async (slug: string) => {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const { supabase } = await getViewer();
  const { data, error } = await supabase.from("exercises").select("*").eq("slug", slug).maybeSingle();
  check(error, "library exercise");
  return data as FullRow | null;
});

export async function loadExercise(slug: string, pick?: string | null): Promise<ComponentProps<typeof LibraryDetail>> {
  const [{ profile }, { locale }, ex] = await Promise.all([getViewer(), getI18n(), getExercise(slug)]);
  if (!ex) notFound();
  return { exercise: detail(ex, profile, locale), pickDayId: pickFor(profile, pick), visitor: !profile };
}

/** Every exercise at once, so the phone app can show them without reception. */
export async function loadAllExercises(): Promise<Record<string, ComponentProps<typeof LibraryDetail>>> {
  const [{ supabase, profile }, { locale }] = await Promise.all([getViewer(), getI18n()]);
  const { data, error } = await supabase.from("exercises").select("*");
  check(error, "library all");
  return Object.fromEntries(((data ?? []) as FullRow[]).map((ex) => [`/library/${ex.slug}`, { exercise: detail(ex, profile, locale), pickDayId: null, visitor: !profile }]));
}
