import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { LibraryDetail } from "@/components/library/LibraryDetail";
import { getViewer } from "@/lib/data";
import { getI18n } from "@/lib/i18n/server";
import { adaptationNote, type ExerciseRow } from "@/lib/plan/exercises";
import { uuid } from "@/lib/validation";

const getExercise = cache(async (slug: string) => {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const { supabase } = await getViewer();
  return (await supabase.from("exercises").select("*").eq("slug", slug).maybeSingle()).data;
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const [{ slug }, { t }] = await Promise.all([params, getI18n()]);
  const ex = await getExercise(slug);
  if (!ex) return {};
  return { title: t.library.exerciseTitle(ex.name), description: t.library.exerciseDescription(ex.name), alternates: { canonical: `/library/${slug}` } };
}

export default async function LibraryDetailPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ pick?: string }> }) {
  const [{ slug }, { pick }, { profile }] = await Promise.all([params, searchParams, getViewer()]);
  const ex = await getExercise(slug);
  if (!ex) notFound();
  const day = uuid.safeParse(pick);
  return (
    <LibraryDetail
      exercise={{
        id: ex.id, slug: ex.slug, name: ex.name, muscles: ex.muscle_groups, equipment: ex.equipment, difficulty: ex.difficulty,
        pattern: (ex.demo_keyframes as { pattern?: string } | null)?.pattern ?? "squat",
        cues: String(ex.form_cues ?? "").split(";").map((s) => s.trim()).filter(Boolean),
        mistakes: ex.common_mistakes ?? [],
        adaptation: adaptationNote(ex as unknown as ExerciseRow, profile?.limitations ?? []),
      }}
      pickDayId={profile && day.success ? day.data : null}
      visitor={!profile}
    />
  );
}
