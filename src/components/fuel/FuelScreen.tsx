"use client";

import { useOptimistic, useState, type CSSProperties } from "react";
import { logFuel, removeFuelItem, saveFuelItem, undoFuel } from "@/app/(tabs)/fuel/actions";
import { GlassHeader, ProfileButton } from "@/components/glass/Header";
import { Icon } from "@/components/glass/Icon";
import { Sheet } from "@/components/Sheet";
import { presetFor, suggestedKinds, type Body, type FuelItem } from "@/lib/coach/fuel";
import { amountLabel, fuelName } from "@/lib/coach/nudges";
import { formatDate } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/client";
import { tapFeedback } from "@/lib/native";
import { useRun } from "@/lib/use-run";
import type { FuelKind } from "@/lib/validation";
import { FUEL_LOOK } from "./look";

type Draft = Omit<FuelItem, "id" | "total"> & { id: string | null };
type Change = { id: string; by: number } | { drop: string };
const HOURS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
const UNITS: FuelItem["unit"][] = ["g", "ml", "scoop", "pill", "kcal", "x"];

export function FuelScreen({ items, days, history, body, name }: { items: FuelItem[]; days: string[]; history: Record<string, number[]>; body: Body; name: string }) {
  const { locale, t } = useI18n();
  const [busy, run] = useRun();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [amounts, setAmounts] = useState<Record<string, number>>({});
  const [shown, change] = useOptimistic(items, (list, c: Change) => ("drop" in c ? list.filter((i) => i.id !== c.drop) : list.map((i) => (i.id === c.id ? { ...i, total: Math.max(0, i.total + c.by) } : i))));
  const missing = [...suggestedKinds(body), "custom" as const].filter((k) => k === "custom" || !shown.some((i) => i.kind === k));
  const start = (kind: FuelKind) => setDraft({ id: null, kind, name: kind === "custom" ? "" : null, ...presetFor(kind, body) });
  const log = (item: FuelItem, amount: number) => { tapFeedback(); run(async () => { change({ id: item.id, by: amount }); await logFuel(item.id, amount); }); };

  return (
    <main className="gl-page">
      <GlassHeader eyebrow={t.fuel.eyebrow} title={t.fuel.title} actions={<ProfileButton name={name} />} />
      <div className="gl-stack">
        {shown.length === 0 && (
          <section className="gl-surf gl-surf--accent"><h2 style={{ margin: 0, fontSize: 19 }}>{t.fuel.startTitle}</h2><p className="gl-note" style={{ margin: "4px 0 0", fontSize: 15 }}>{t.fuel.emptyBody}</p></section>
        )}
        {shown.map((item) => {
          const look = FUEL_LOOK[item.kind];
          const done = item.total >= item.dailyTarget;
          const label = fuelName(item, locale);
          const amount = amounts[item.id] ?? item.step;
          const week = [...(history[item.id] ?? []).slice(0, -1), item.total];
          const top = Math.max(item.dailyTarget, ...week);
          return (
            <section key={item.id} className="gl-surf" style={{ "--c": done ? "var(--green)" : look.color } as CSSProperties} aria-label={label}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span aria-hidden className="gl-chipicon" style={{ fontSize: 21, background: "rgba(255,255,255,.07)" }}>{look.emoji}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{label}</h2>
                  <span className="gl-note"><bdi>{amountLabel(item.total, item.unit, locale)}</bdi> {t.fuel.of} <bdi>{amountLabel(item.dailyTarget, item.unit, locale)}</bdi></span>
                </div>
                {done && <span className="gl-pill gl-pill--ok"><Icon name="check" size={14} />{t.fuel.reached}</span>}
                <button type="button" className="gl-iconbtn" aria-label={t.fuel.edit(label)} onClick={() => setDraft({ ...item })}><Icon name="more" /></button>
              </div>
              <div className="fuel-bar" style={{ margin: "14px 0", height: 10 }}><span style={{ transform: `scaleX(${Math.min(1, item.total / item.dailyTarget)})` }} /></div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="gl-iconbtn" style={{ width: 50, height: 50 }} aria-label={t.fuel.undo(label)} disabled={item.total <= 0} onClick={() => run(async () => { change({ id: item.id, by: -item.step }); await undoFuel(item.id); })}><Icon name="undo" /></button>
                <button type="button" className="gl-btn gl-btn--soft" style={{ flex: 1 }} aria-label={t.fuel.addTo(amountLabel(amount, item.unit, locale), label)} onClick={() => log(item, amount)}><Icon name="plus" size={18} /><bdi>{amountLabel(amount, item.unit, locale)}</bdi></button>
                {item.kind === "water" && [500].map((ml) => <button key={ml} type="button" className="gl-btn" aria-label={t.fuel.addTo(amountLabel(ml, "ml", locale), label)} onClick={() => log(item, ml)}><bdi>+{ml}</bdi></button>)}
                {item.unit === "g" && <button type="button" className="gl-iconbtn" style={{ width: 50, height: 50 }} onClick={() => setAmounts((a) => ({ ...a, [item.id]: amount >= item.step * 3 ? item.step : amount + (item.step >= 10 ? 5 : 1) }))}><b aria-hidden dir="ltr" style={{ fontSize: 16 }}>+{item.step >= 10 ? 5 : 1}</b><span className="sr-only">{t.fuel.bigger}</span></button>}
              </div>
              <div role="img" aria-label={t.fuel.weekLabel(week.filter((n) => n >= item.dailyTarget).length)} style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 6, marginTop: 16 }}>
                {week.map((n, i) => (
                  <span key={days[i]} style={{ display: "grid", gap: 5, justifyItems: "center" }}>
                    <span style={{ position: "relative", width: "100%", height: 34, borderRadius: 7, overflow: "hidden", background: "rgba(255,255,255,.07)" }}><span style={{ position: "absolute", inset: "auto 0 0", height: `${(n / top) * 100}%`, background: n >= item.dailyTarget ? "var(--green)" : look.color, opacity: n >= item.dailyTarget ? 1 : 0.6, transition: "height .4s ease" }} /></span>
                    <span style={{ fontSize: 11, fontWeight: 600, color: "var(--ink-faint)" }}>{formatDate(locale, `${days[i]}T12:00:00Z`, { weekday: "narrow" })}</span>
                  </span>
                ))}
              </div>
            </section>
          );
        })}

        <h2 className="gl-label">{t.fuel.addTitle}</h2>
        <div className="gl-chips">{missing.map((k) => <button key={k} type="button" className="gl-chip" onClick={() => start(k)}><span aria-hidden>{FUEL_LOOK[k].emoji}</span> {fuelName({ kind: k, name: null }, locale)}</button>)}</div>
        <p className="gl-note" style={{ padding: "2px 4px" }}>{t.fuel.disclaimer}</p>
      </div>

      <Sheet open={draft !== null} onClose={() => setDraft(null)} title={draft ? (draft.id ? fuelName(draft, locale) : t.fuel.track(draft.kind === "custom" ? "" : fuelName(draft, locale))) : ""}>
        {draft && (
          <form style={{ display: "grid", gap: 16 }} onSubmit={(e) => {
            e.preventDefault();
            const { id, ...item } = draft;
            const input = { kind: item.kind, name: item.kind === "custom" ? item.name : null, unit: item.unit, dailyTarget: item.dailyTarget, step: item.step, remindHours: item.remindHours };
            run(async () => { await saveFuelItem(id, input); setDraft(null); });
          }}>
            {draft.kind === "custom" && (
              <>
                <label style={{ display: "grid", gap: 6 }}><span className="gl-note">{t.fuel.nameLabel}</span><input className="gl-field" required maxLength={40} value={draft.name ?? ""} placeholder={t.fuel.namePlaceholder} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
                <div className="gl-chips" role="group" aria-label={t.fuel.unitLabel}>{UNITS.map((u) => <button key={u} type="button" className="gl-chip" aria-pressed={draft.unit === u} onClick={() => setDraft({ ...draft, unit: u })}>{t.fuel.units[u]}</button>)}</div>
              </>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <Amount label={t.fuel.targetLabel} unit={t.fuel.units[draft.unit]} value={draft.dailyTarget} max={20000} onChange={(dailyTarget) => setDraft({ ...draft, dailyTarget })} />
              <Amount label={t.fuel.stepLabel} unit={t.fuel.units[draft.unit]} value={draft.step} max={5000} onChange={(step) => setDraft({ ...draft, step })} />
            </div>
            <div style={{ display: "grid", gap: 8 }}>
              <span className="gl-note" id="remind">{t.fuel.remindLabel}</span>
              <div className="gl-chips" role="group" aria-labelledby="remind">{HOURS.map((h) => {
                const on = draft.remindHours.includes(h);
                return <button key={h} type="button" className="gl-chip" dir="ltr" aria-pressed={on} onClick={() => setDraft({ ...draft, remindHours: on ? draft.remindHours.filter((x) => x !== h) : [...draft.remindHours, h] })}>{h}:00</button>;
              })}</div>
            </div>
            <button type="submit" className="gl-btn gl-btn--main" disabled={busy || !(draft.dailyTarget > 0) || !(draft.step > 0)}>{busy ? t.common.saving : t.common.save}</button>
            {draft.id && <button type="button" className="gl-btn gl-btn--bad" onClick={() => { const id = draft.id!; setDraft(null); run(async () => { change({ drop: id }); await removeFuelItem(id); }); }}>{t.fuel.stop}</button>}
          </form>
        )}
      </Sheet>
    </main>
  );
}

function Amount({ label, unit, value, max, onChange }: { label: string; unit: string; value: number; max: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  return (
    <label style={{ display: "grid", gap: 6 }}>
      <span className="gl-note">{label} ({unit})</span>
      <input className="gl-field" inputMode="decimal" required value={text} onChange={(e) => { const next = e.target.value.replace(",", ".").replace(/[^\d.]/g, "").slice(0, 7); setText(next); onChange(Math.min(max, Number.parseFloat(next) || 0)); }} />
    </label>
  );
}
