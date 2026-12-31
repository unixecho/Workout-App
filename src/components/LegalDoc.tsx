"use client";

import { GlassHeader } from "@/components/glass/Header";
import { Icon } from "@/components/glass/Icon";
import { useI18n } from "@/lib/i18n/client";
import { formatDate } from "@/lib/i18n/format";
import { isFinal, UPDATED } from "@/lib/legal/details";
import { legalText, type LegalPage } from "@/lib/legal/text";

export function LegalDoc({ page }: { page: LegalPage }) {
  const { locale, t } = useI18n();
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
