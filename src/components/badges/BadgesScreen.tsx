"use client";

import { useState } from "react";
import { GlassHeader } from "@/components/glass/Header";
import { Icon } from "@/components/glass/Icon";
import { toast } from "@/components/glass/controls";
import { Sheet } from "@/components/Sheet";
import { isRtl } from "@/lib/i18n";
import { siteHost } from "@/lib/device";
import { useI18n } from "@/lib/i18n/client";
import { formatNumber } from "@/lib/i18n/format";
import { drawCard, shareImage } from "@/lib/share";

export interface BadgeTile { key: string; section: string; name: string; description: string; earnedAt: string | null; progress: { current: number; target: number } | null; secret: boolean }

const SECTIONS: Record<string, string> = { streaks: "🔥", milestones: "🏆", volume: "🏋️", social: "🤝", special: "✨" };

export function BadgesScreen({ tiles, earnedCount, totalCount }: { tiles: BadgeTile[]; earnedCount: number; totalCount: number }) {
  const { locale, t } = useI18n();
  const [open, setOpen] = useState<BadgeTile | null>(null);
  const [sharing, setSharing] = useState(false);
  const share = async (badge: BadgeTile) => {
    setSharing(true);
    try {
      const card = await drawCard({ headline: badge.name, tiles: [], lines: [badge.description], footer: t.share.footer(siteHost()), rtl: isRtl(locale) });
      const how = await shareImage(card, t.share.text(badge.name));
      if (how === "saved") toast(t.share.saved, "ok");
    } catch { toast(t.common.failed, "bad"); }
    setSharing(false);
  };
  return (
    <main className="gl-page gl-page--bare">
      <GlassHeader back="/stats" eyebrow={t.badges.earnedOf(earnedCount, totalCount)} title={t.badges.title} />
      <div className="gl-stack">
        {Object.keys(SECTIONS).map((section) => {
          const inSection = tiles.filter((b) => b.section === section);
          if (!inSection.length) return null;
          return (
            <section key={section} className="gl-surf">
              <h2 className="gl-label" style={{ margin: "0 0 14px" }}>{t.badges.sections[section] ?? section}</h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "16px 8px" }}>
                {inSection.map((b) => (
                  <button key={b.key} type="button" onClick={() => setOpen(b)} style={{ display: "grid", justifyItems: "center", alignContent: "start", gap: 8 }}>
                    <Medal badge={b} size={64} />
                    <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.25, textAlign: "center", color: b.earnedAt ? "var(--ink)" : "var(--ink-dim)" }}>{b.name}</span>
                    {!b.earnedAt && <span className="sr-only">{t.badges.notYet}</span>}
                    {b.earnedAt ? <span className="gl-note" style={{ fontSize: 12 }}>{b.earnedAt}</span> : b.progress && <span className="bar" style={{ width: "76%", height: 5 }}><span style={{ transform: `scaleX(${Math.min(1, b.progress.current / b.progress.target)})` }} /></span>}
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open?.name}>
        {open && (
          <div style={{ display: "grid", justifyItems: "center", gap: 14, textAlign: "center" }}>
            <Medal badge={open} size={96} />
            <p style={{ margin: 0, color: "var(--ink-dim)", lineHeight: 1.5 }}>{open.description}</p>
            {open.earnedAt && <><span className="gl-pill gl-pill--ok">{t.badges.earnedOn(open.earnedAt)}</span><button type="button" className="gl-btn gl-btn--main gl-btn--wide" disabled={sharing} onClick={() => share(open)}><Icon name="share" size={18} />{t.share.button}</button></>}
            {open.progress && <div style={{ width: "100%" }}><span className="bar"><span style={{ transform: `scaleX(${Math.min(1, open.progress.current / open.progress.target)})` }} /></span><p className="gl-note" style={{ marginBottom: 0 }}><bdi>{formatNumber(locale, open.progress.current)} / {formatNumber(locale, open.progress.target)}</bdi></p></div>}
          </div>
        )}
      </Sheet>
    </main>
  );
}

function Medal({ badge, size }: { badge: BadgeTile; size: number }) {
  const on = badge.earnedAt !== null;
  return <span aria-hidden style={{ width: size, height: size, borderRadius: 999, display: "grid", placeItems: "center", fontSize: size * 0.42, background: on ? "linear-gradient(135deg, rgba(61,139,253,.5), rgba(48,209,88,.42))" : "rgba(255,255,255,.05)", boxShadow: on ? "inset 0 1px 0 rgba(255,255,255,.35), 0 10px 26px -12px rgba(61,139,253,.8)" : "inset 0 0 0 1px rgba(255,255,255,.08)", filter: on ? "none" : "grayscale(1)", opacity: on ? 1 : 0.6 }}>{badge.secret ? "❔" : (SECTIONS[badge.section] ?? "🏅")}</span>;
}
