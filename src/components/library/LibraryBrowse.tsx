"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { ExerciseFigure } from "@/components/ExerciseDemo";
import { GlassHeader } from "@/components/glass/Header";
import { Icon } from "@/components/glass/Icon";
import { useI18n } from "@/lib/i18n/client";

export interface LibraryItem { slug: string; name: string; english: string; muscles: string[]; equipment: string; difficulty: number; pattern: string; warns: boolean; fits: boolean }

const FILTERS: Record<string, string[] | null> = {
  All: null, "Safe for me": null, Legs: ["Quads", "Glutes", "Hamstrings", "Calves"], Push: ["Chest", "Triceps", "Delts"], Pull: ["Back", "Biceps"], Core: ["Core"], Cardio: ["Cardio"], "Warm-up": ["Warmup"],
};

export function LibraryBrowse({ items, pickDayId, visitor }: { items: LibraryItem[]; pickDayId: string | null; visitor: boolean }) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState(pickDayId ? "Safe for me" : "All");
  const needle = useDeferredValue(query).trim().toLowerCase();
  const shown = useMemo(() => items.filter((e) => {
    // Both languages: many people know the English name of an exercise.
    if (needle && ![e.name, e.english, ...e.muscles, ...e.muscles.map((m) => t.content.muscles[m] ?? "")].some((s) => s.toLowerCase().includes(needle))) return false;
    if (filter === "Safe for me") return e.fits;
    const muscles = FILTERS[filter];
    return !muscles || e.muscles.some((m) => muscles.includes(m));
  }), [items, needle, filter, t]);

  return (
    <main className="gl-page gl-page--bare">
      <GlassHeader back={visitor ? "/" : pickDayId ? `/sessions/${pickDayId}` : "/plan"} eyebrow={pickDayId ? t.library.pickTitle : t.library.browseEyebrow} title={t.library.browse} />
      <div className="gl-stack">
        <label style={{ position: "relative", display: "block" }}>
          <span className="sr-only">{t.library.searchPlaceholder}</span>
          <span style={{ position: "absolute", insetInlineStart: 14, top: 0, bottom: 0, display: "grid", placeItems: "center", color: "var(--ink-dim)", pointerEvents: "none" }}><Icon name="search" size={18} /></span>
          <input type="search" className="gl-field" style={{ paddingInlineStart: 42 }} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.library.searchPlaceholder} />
        </label>
        <div className="gl-chips gl-chips--scroll" role="group" aria-label={t.library.filterLabel}>
          {Object.keys(FILTERS).filter((f) => !visitor || f !== "Safe for me").map((f) => <button key={f} type="button" className="gl-chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>{t.library.filters[f] ?? f}</button>)}
        </div>
        <p className="gl-note" aria-live="polite" style={{ margin: "0 4px" }}>{shown.length ? t.library.count(shown.length) : t.library.noMatches}</p>
        {shown.length > 0 && (
          <div className="gl-surf gl-surf--flush">
            {shown.map((e) => (
              <Link key={e.slug} prefetch={false} href={`/library/${e.slug}${pickDayId ? `?pick=${pickDayId}` : ""}`} className="gl-row" style={{ contentVisibility: "auto", containIntrinsicSize: "auto 84px" }}>
                <span aria-hidden style={{ width: 58, height: 58, flex: "none", borderRadius: 14, background: "rgba(255,255,255,.05)", display: "grid", placeItems: "center", overflow: "hidden" }}><ExerciseFigure pattern={e.pattern} size={56} animate={false} stroke="var(--ink-dim)" /></span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 16 }}>{e.name}{e.warns && <span role="img" aria-label={t.editor.adapted} style={{ color: "var(--amber)" }}><Icon name="shield" size={15} /></span>}</b>
                  <span className="gl-note">{e.muscles.slice(0, 2).map((m) => t.content.muscles[m] ?? m).join(", ")} · {t.library.equipment[e.equipment] ?? e.equipment}</span>
                </span>
                <Difficulty level={e.difficulty} />
              </Link>
            ))}
          </div>
        )}
        {visitor && <TryIt />}
      </div>
    </main>
  );
}

export function Difficulty({ level }: { level: number }) {
  const { t } = useI18n();
  return <span role="img" aria-label={t.library.difficulty(level)} style={{ display: "flex", gap: 4 }}>{[1, 2, 3].map((d) => <span key={d} style={{ width: 6, height: 6, borderRadius: 9, background: d <= level ? "var(--blue-ink)" : "rgba(255,255,255,.16)" }} />)}</span>;
}

/** Visitors who found an exercise through a search engine. */
export function TryIt() {
  const { t } = useI18n();
  return <section className="gl-surf gl-surf--accent" style={{ display: "grid", gap: 12 }}><b style={{ fontSize: 18 }}>{t.library.tryTitle}</b><p style={{ margin: 0, lineHeight: 1.5 }}>{t.library.tryBody}</p><Link href="/onboarding" className="gl-btn gl-btn--main">{t.onboarding.startFree}</Link></section>;
}
