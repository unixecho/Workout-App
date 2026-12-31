"use client";

import { addToSession } from "@/app/library/actions";
import { Exercise3D } from "@/components/Exercise3D";
import { GlassHeader } from "@/components/glass/Header";
import { Icon } from "@/components/glass/Icon";
import { useI18n } from "@/lib/i18n/client";
import { useRun } from "@/lib/use-run";
import { Difficulty, TryIt } from "./LibraryBrowse";

interface Props {
  exercise: { id: string; slug: string; name: string; muscles: string[]; equipment: string; difficulty: number; pattern: string; cues: string[]; mistakes: string[]; mistakesShown: string[]; adaptation: string | null };
  pickDayId: string | null;
  visitor: boolean;
}

export function LibraryDetail({ exercise: e, pickDayId, visitor }: Props) {
  const { t } = useI18n();
  const [busy, run] = useRun();
  return (
    <main className="gl-page gl-page--bare" style={pickDayId ? { paddingBottom: "calc(120px + var(--safe-bottom))" } : undefined}>
      <GlassHeader back={`/library${pickDayId ? `?pick=${pickDayId}` : ""}`} eyebrow={t.library.equipment[e.equipment] ?? e.equipment} title={e.name} />
      <div className="gl-stack">
        <Exercise3D slug={e.slug} pattern={e.pattern} name={e.name} muscles={e.muscles} mistakes={e.mistakes} shown={e.mistakesShown} height={340} />
        <div className="gl-chips" style={{ alignItems: "center" }}>
          {e.muscles.map((m) => <span key={m} className="gl-pill gl-pill--accent">{t.content.muscles[m] ?? m}</span>)}
          <Difficulty level={e.difficulty} />
        </div>
        {e.adaptation && <section className="gl-surf gl-surf--warm"><h2 style={head}><Icon name="shield" size={18} />{t.library.forYouTitle}</h2><p style={{ margin: 0, lineHeight: 1.5 }} dir="auto">{e.adaptation}</p></section>}
        {e.cues.length > 0 && <Points title={t.library.formTitle} items={e.cues} ordered />}
        {e.mistakes.length > 0 && <Points title={t.library.commonMistakes} items={e.mistakesShown} />}
        {visitor && <TryIt />}
      </div>
      {pickDayId && <div className="wp-foot"><button type="button" className="gl-btn gl-btn--main gl-btn--wide" disabled={busy} onClick={() => run(() => addToSession(pickDayId, e.id))}><Icon name="plus" size={18} />{busy ? t.library.adding : t.library.addToSession}</button></div>}
    </main>
  );
}

const head = { display: "flex", alignItems: "center", gap: 8, margin: "0 0 10px", fontSize: 17, fontWeight: 700 } as const;

/** Cues are numbered steps; mistakes are warnings. */
function Points({ title, items, ordered = false }: { title: string; items: string[]; ordered?: boolean }) {
  const List = ordered ? "ol" : "ul";
  return (
    <section className="gl-surf">
      <h2 style={head}>{title}</h2>
      <List style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
        {items.map((text, i) => (
          <li key={text} style={{ display: "flex", gap: 10, lineHeight: 1.45 }}>
            <span aria-hidden style={{ flex: "none", width: 24, height: 24, borderRadius: 9, display: "grid", placeItems: "center", fontSize: 13, fontWeight: 800, background: ordered ? "rgba(61,139,253,.2)" : "rgba(255,159,10,.18)", color: ordered ? "var(--blue-ink)" : "var(--amber)" }}>{ordered ? i + 1 : <Icon name="alert" size={15} />}</span>
            <span dir="auto" style={{ flex: 1, textAlign: "start" }}>{text}</span>
          </li>
        ))}
      </List>
    </section>
  );
}
