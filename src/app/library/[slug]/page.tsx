import type { Metadata } from "next";
import { LibraryDetail } from "@/components/library/LibraryDetail";
import { exerciseName } from "@/lib/i18n/exercises";
import { getI18n } from "@/lib/i18n/server";
import { getExercise, loadExercise } from "@/lib/server/screens/library";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ pick?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ slug }, { locale, t }] = await Promise.all([params, getI18n()]);
  const ex = await getExercise(slug);
  if (!ex) return {};
  return { title: t.library.exerciseTitle(exerciseName(ex, locale)), description: t.library.exerciseDescription(exerciseName(ex, locale)), alternates: { canonical: `/library/${slug}` } };
}

export default async function LibraryDetailPage({ params, searchParams }: Props) {
  return <LibraryDetail {...await loadExercise((await params).slug, (await searchParams).pick)} />;
}
