import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GlassHeader } from "@/components/glass/Header";
import { Icon } from "@/components/glass/Icon";
import { formatDate } from "@/lib/i18n/format";
import { getI18n } from "@/lib/i18n/server";
import { isFinal, UPDATED } from "@/lib/legal/details";
import { LEGAL_PAGES, legalText, type LegalPage } from "@/lib/legal/text";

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
  const { locale, t } = await getI18n();
  return (
    <main className="gl-page gl-page--bare">
      <GlassHeader back title={t.legal.titles[page]} eyebrow={t.legal.updated(formatDate(locale, UPDATED, { day: "numeric", month: "long", year: "numeric" }))} />
      <div className="gl-stack lg-doc">
        {!isFinal() && <p className="wp-note wp-note--warm" style={{ margin: 0 }}><Icon name="info" size={18} /><span>{t.legal.draft}</span></p>}
        <article className="gl-surf">
          {legalText(page, locale).map((s, i) => (
            <section key={s.h}>
              <h2 style={i === 0 ? { marginTop: 0 } : undefined}>{s.h}</h2>
              {s.li && <ul>{s.li.map((x) => <li key={x}>{x}</li>)}</ul>}
              {s.p?.map((x) => <p key={x}>{x}</p>)}
            </section>
          ))}
        </article>
      </div>
    </main>
  );
}
