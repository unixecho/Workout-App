import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { LibraryDetail } from "@/components/library/LibraryDetail";
import { getViewer } from "@/lib/data";
import { cueSteps, exerciseCue, exerciseName, sentence } from "@/lib/i18n/exercises";
import { getI18n } from "@/lib/i18n/server";
import { adaptationNote, type ExerciseRow } from "@/lib/plan/exercises";
import { uuid } from "@/lib/validation";

const getExercise = cache(async (slug: string) => {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const { supabase } = await getViewer();
  return (await supabase.from("exercises").select("*").eq("slug", slug).maybeSingle()).data;
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const [{ slug }, { locale, t }] = await Promise.all([params, getI18n()]);
  const ex = await getExercise(slug);
  if (!ex) return {};
  return { title: t.library.exerciseTitle(exerciseName(ex, locale)), description: t.library.exerciseDescription(exerciseName(ex, locale)), alternates: { canonical: `/library/${slug}` } };
}

export default async function LibraryDetailPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ pick?: string }> }) {
  const [{ slug }, { pick }, { profile }, { locale }] = await Promise.all([params, searchParams, getViewer(), getI18n()]);
  const ex = await getExercise(slug);
  if (!ex) notFound();
  const day = uuid.safeParse(pick);
  return (
    <LibraryDetail
      exercise={{
        id: ex.id, slug: ex.slug, name: exerciseName(ex, locale), muscles: ex.muscle_groups, equipment: ex.equipment, difficulty: ex.difficulty,
        pattern: (ex.demo_keyframes as { pattern?: string } | null)?.pattern ?? "squat",
        cues: cueSteps(exerciseCue(ex, locale)),
        mistakes: ex.common_mistakes ?? [],
        mistakesShown: ((ex.common_mistakes ?? []) as string[]).map((m) => sentence(m, locale)),
        adaptation: sentence(adaptationNote(ex as unknown as ExerciseRow, profile?.limitations ?? []), locale),
      }}
      pickDayId={profile && day.success ? day.data : null}
      visitor={!profile}
    />
  );
}
