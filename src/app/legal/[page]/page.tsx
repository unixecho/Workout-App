import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalDoc } from "@/components/LegalDoc";
import { getI18n } from "@/lib/i18n/server";
import { isFinal } from "@/lib/legal/details";
import { LEGAL_PAGES, type LegalPage } from "@/lib/legal/text";

type Props = { params: Promise<{ page: string }> };
const asPage = (p: string) => LEGAL_PAGES.find((x): x is LegalPage => x === p) ?? null;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = asPage((await params).page);
  if (!page) return {};
  const { t } = await getI18n();
  return { title: t.legal.titles[page], alternates: { canonical: `/legal/${page}` }, robots: { index: isFinal() } };
}

export default async function LegalDocument({ params }: Props) {
  const page = asPage((await params).page);
  if (!page) notFound();
  return <LegalDoc page={page} />;
}
