import { LibraryBrowse } from "@/components/library/LibraryBrowse";
import { getI18n } from "@/lib/i18n/server";
import { loadLibrary } from "@/lib/server/screens/library";

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t.library.metaTitle, description: t.library.metaDescription, alternates: { canonical: "/library" } };
}

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ pick?: string }> }) {
  return <LibraryBrowse {...await loadLibrary((await searchParams).pick)} />;
}
