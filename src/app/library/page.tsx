import { LibraryBrowse, type LibraryItem } from "@/components/library/LibraryBrowse";
import { getViewer } from "@/lib/data";
import { getI18n } from "@/lib/i18n/server";
import { conflictsHard, type ExerciseRow } from "@/lib/plan/exercises";
import { canDo } from "@/lib/plan/gear";
import type { Equipment } from "@/lib/plan/generate";
import { uuid } from "@/lib/validation";

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t.library.metaTitle, description: t.library.metaDescription, alternates: { canonical: "/library" } };
}

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ pick?: string }> }) {
  const { pick } = await searchParams;
  const { supabase, profile } = await getViewer();
  const { data } = await supabase.from("exercises").select("id, slug, name, muscle_groups, equipment, difficulty, demo_keyframes, adaptations").order("name");
  const limits: string[] = profile?.limitations ?? [];
  const items: LibraryItem[] = ((data ?? []) as (ExerciseRow & { demo_keyframes: { pattern?: string } | null })[]).map((e) => ({
    slug: e.slug, name: e.name, muscles: e.muscle_groups, equipment: e.equipment, difficulty: e.difficulty,
    pattern: e.demo_keyframes?.pattern ?? "squat",
    warns: limits.some((l) => e.adaptations?.[l.toLowerCase()]),
    fits: canDo(e, (profile?.equipment ?? "full_gym") as Equipment, profile?.gear ?? []) && !conflictsHard(e, limits),
  }));
  const day = uuid.safeParse(pick);
  return <LibraryBrowse items={items} pickDayId={profile && day.success ? day.data : null} visitor={!profile} />;
}
