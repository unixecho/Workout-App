"use client";

import Link from "next/link";
import { useOptimistic } from "react";
import { logFuel } from "@/app/(tabs)/fuel/actions";
import { Icon } from "@/components/glass/Icon";
import type { FuelItem } from "@/lib/coach/fuel";
import { amountLabel, fuelName } from "@/lib/coach/nudges";
import { useI18n } from "@/lib/i18n/client";
import { tapFeedback } from "@/lib/native";
import { useRun } from "@/lib/use-run";
import { FUEL_LOOK } from "./look";

/** Today's water, protein and supplements: one tap adds one portion. */
export function FuelStrip({ items }: { items: FuelItem[] }) {
  const { locale, t } = useI18n();
  const [, run] = useRun();
  const [shown, add] = useOptimistic(items, (list, id: string) => list.map((i) => (i.id === id ? { ...i, total: i.total + i.step } : i)));
  return (
    <section aria-label={t.fuel.title}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", margin: "2px 4px 6px" }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{t.fuel.title}</h2>
        <Link href="/fuel" className="gl-btn gl-btn--small" style={{ background: "none", boxShadow: "none", color: "var(--blue-ink)", marginInlineEnd: -12 }}>{t.fuel.open}</Link>
      </div>
      {shown.length === 0 ? (
        <Link href="/fuel" className="gl-surf" style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <span className="gl-chipicon"><Icon name="drop" /></span>
          <span style={{ flex: 1 }}><b>{t.fuel.startTitle}</b><span className="gl-note" style={{ display: "block" }}>{t.fuel.startBody}</span></span>
          <span style={{ color: "var(--blue-ink)" }}><Icon name="plus" /></span>
        </Link>
      ) : (
        <div className="fuel-strip">
          {shown.map((item) => {
            const look = FUEL_LOOK[item.kind];
            const done = item.total >= item.dailyTarget;
            const name = fuelName(item, locale);
            return (
              <button key={item.id} type="button" className="fuel-quick" style={{ "--c": done ? "var(--green)" : look.color } as React.CSSProperties}
                onClick={() => { tapFeedback(); run(async () => { add(item.id); await logFuel(item.id, item.step); }); }}>
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span aria-hidden style={{ fontSize: 19 }}>{look.emoji}</span><b style={{ flex: 1, fontSize: 14.5 }}>{name}</b>
                  <span style={{ color: done ? "var(--green)" : "var(--ink-dim)" }}><Icon name={done ? "check" : "plus"} size={18} /></span>
                </span>
                <span className="fuel-bar"><span style={{ transform: `scaleX(${Math.min(1, item.total / item.dailyTarget)})` }} /></span>
                <span className="gl-note" style={{ fontSize: 12.5 }}><bdi>{amountLabel(item.total, item.unit, locale)}</bdi> / <bdi>{amountLabel(item.dailyTarget, item.unit, locale)}</bdi></span>
                <span className="sr-only">{t.fuel.addTo(amountLabel(item.step, item.unit, locale), name)}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
