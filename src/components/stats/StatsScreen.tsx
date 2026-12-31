"use client";

import Link from "next/link";
import { useState } from "react";
import { addWeighIn } from "@/app/(tabs)/stats/actions";
import { GlassHeader, ProfileButton } from "@/components/glass/Header";
import { Icon } from "@/components/glass/Icon";
import { ProgressRing } from "@/components/ProgressRing";
import { Sheet } from "@/components/Sheet";
import { useI18n } from "@/lib/i18n/client";
import { formatDate, formatNumber } from "@/lib/i18n/format";
import { showWeight, toKg, unitLabel, weightText, type UnitPref } from "@/lib/units";
import { useRun } from "@/lib/use-run";

interface Props {
  name: string;
  unit: UnitPref;
  streak: number;
  longest: number;
  freezes: number;
  weekDone: number;
  weekPlanned: number;
  consistency: number[];
  weighIns: { kg: number; at: string }[];
  currentWeightKg: number | null;
  targetWeightKg: number | null;
  totals: { workouts: number; minutes: number; reps: number; volumeKg: number };
  balance: [string, number][];
  records: { name: string; kg: number; oneRepKg: number }[];
  progression: { slug: string; name: string; points: { at: string; kg: number }[] }[];
  badges: { earned: number; total: number };
  history: { id: string; title: string; date: string; minutes: number }[];
}

const h2 = { margin: 0, fontSize: 17, fontWeight: 700 } as const;

export function StatsScreen(p: Props) {
  const { locale, t } = useI18n();
  const [weighing, setWeighing] = useState(false);
  const [text, setText] = useState("");
  const [busy, run] = useRun();
  const most = Math.max(1, ...p.consistency);
  const topMuscle = Math.max(1, ...p.balance.map(([, n]) => n));
  const typed = Number.parseFloat(text);
  const unit = unitLabel(p.unit, t);
  const totals: [string, number][] = [[t.stats.workouts, p.totals.workouts], [t.stats.minutes, p.totals.minutes], [t.stats.reps, p.totals.reps]];
  if (p.totals.volumeKg > 0) totals.push([t.player.tileVolume(unit), showWeight(p.totals.volumeKg, p.unit)]);

  return (
    <main className="gl-page">
      <GlassHeader eyebrow={t.stats.eyebrow} title={t.stats.title} actions={<ProfileButton name={p.name} />} />
      <div className="gl-stack">
        <section className="gl-surf gl-surf--warm" style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span aria-hidden style={{ fontSize: 42, lineHeight: 1 }}>🔥</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, display: "flex", alignItems: "baseline", gap: 8 }}><span style={{ fontSize: 38, fontWeight: 800, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{p.streak}</span><span style={{ fontWeight: 600 }}>{t.stats.dayStreak(p.streak)}</span></p>
            <span className="gl-note">{t.stats.longest(p.longest)}</span>
          </div>
          <span className="gl-pill gl-pill--accent" role="img" aria-label={t.stats.freezesLabel(p.freezes)}><span aria-hidden dir="ltr">❄️ ×{p.freezes}</span></span>
        </section>

        <section className="gl-surf" style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <ProgressRing done={p.weekDone} total={Math.max(1, p.weekPlanned)} size={60} />
          <div><h2 style={h2}>{t.stats.sessionsThisWeek(p.weekDone, p.weekPlanned)}</h2><span className="gl-note">{t.stats.keepRhythm}</span></div>
        </section>

        <div className="tiles">{totals.map(([label, n]) => <div key={label} className="tile"><b>{formatNumber(locale, n)}</b><span>{label}</span></div>)}</div>

        <section className="gl-surf">
          <h2 style={h2}>{t.stats.consistency}</h2>
          <div dir="ltr" role="img" aria-label={t.stats.consistencyLabel(p.consistency.reduce((a, b) => a + b, 0))} style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 116, marginTop: 14 }}>
            {p.consistency.map((n, i) => (
              <span key={i} style={{ flex: 1, height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: 5 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: n ? "var(--ink)" : "transparent" }}>{n}</span>
                <span style={{ width: "100%", height: `${Math.max(4, (n / most) * 66)}%`, borderRadius: 8, background: n === 0 ? "rgba(255,255,255,.1)" : i === 7 ? "var(--green)" : "var(--blue)" }} />
                <span dir="auto" style={{ fontSize: 11, fontWeight: 600, color: "var(--ink-dim)", whiteSpace: "nowrap" }}>{i === 7 ? t.stats.now : t.stats.weeksAgo(7 - i)}</span>
              </span>
            ))}
          </div>
        </section>

        {p.progression.length > 0 && <Progression series={p.progression} unit={p.unit} />}

        {p.records.length > 0 && (
          <section className="gl-surf">
            <h2 style={h2}>{t.stats.personalRecords}</h2>
            <p className="gl-note" style={{ margin: "2px 0 8px" }}>{t.stats.oneRepNote}</p>
            {p.records.map((r, i) => (
              <div key={r.name} style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 0" }}>
                <span aria-hidden style={{ width: 24, textAlign: "center", fontSize: 18 }}>{["🥇", "🥈", "🥉"][i] ?? "·"}</span>
                <span style={{ flex: 1, minWidth: 0, fontWeight: 600 }}>{r.name}</span>
                <span style={{ textAlign: "end" }}><b style={{ display: "block", fontVariantNumeric: "tabular-nums" }}><bdi>{weightText(r.kg, p.unit, t)}</bdi></b><span className="gl-note" style={{ fontSize: 12.5 }}>{t.stats.oneRep(weightText(r.oneRepKg, p.unit, t))}</span></span>
              </div>
            ))}
          </section>
        )}

        {p.balance.length > 0 && (
          <section className="gl-surf">
            <h2 style={h2}>{t.stats.muscleBalance}</h2>
            <p className="gl-note" style={{ margin: "2px 0 12px" }}>{t.stats.balanceNote}</p>
            <div style={{ display: "grid", gap: 11 }}>
              {p.balance.map(([muscle, sets]) => (
                <div key={muscle} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ width: 86, fontSize: 14, fontWeight: 600 }}>{t.content.muscles[muscle] ?? muscle}</span>
                  <span className="bar" style={{ flex: 1 }}><span style={{ width: `${(sets / topMuscle) * 100}%` }} /></span>
                  <span style={{ width: 30, textAlign: "end", fontSize: 13, fontWeight: 700, color: "var(--ink-dim)", fontVariantNumeric: "tabular-nums" }}>{sets}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="gl-surf">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <h2 style={h2}>{t.stats.bodyWeight}</h2>
            <button type="button" className="gl-btn gl-btn--small gl-btn--soft" onClick={() => { setText(p.currentWeightKg ? String(showWeight(p.currentWeightKg, p.unit)) : ""); setWeighing(true); }}><Icon name="plus" size={16} />{t.stats.addWeighIn}</button>
          </div>
          <p style={{ margin: "6px 0 0", display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontSize: 32, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{p.currentWeightKg ? showWeight(p.currentWeightKg, p.unit) : "–"}</span><span className="gl-note">{unit}</span>
            {p.targetWeightKg && <span className="gl-pill gl-pill--warm" style={{ marginInlineStart: "auto" }}>{t.stats.goalWeight(weightText(p.targetWeightKg, p.unit, t))}</span>}
          </p>
          {p.weighIns.length >= 2 && <WeightLine data={p.weighIns.map((w) => w.kg)} goal={p.targetWeightKg} />}
        </section>

        <Link href="/badges" className="gl-surf" style={{ display: "flex", alignItems: "center", gap: 13 }}>
          <span className="gl-chipicon gl-chipicon--warm"><Icon name="trophy" /></span>
          <b style={{ flex: 1, fontSize: 16 }}>{t.stats.badgesEarned(p.badges.earned, p.badges.total)}</b>
          <span style={{ color: "var(--ink-faint)" }}><Icon name="next" size={18} flip /></span>
        </Link>

        <section className="gl-surf gl-surf--flush">
          <h2 style={{ ...h2, padding: "16px 16px 8px" }}>{t.stats.history}</h2>
          {p.history.length === 0 ? <p className="gl-note" style={{ margin: 0, padding: "0 16px 18px" }}>{t.stats.historyEmpty}</p> : p.history.map((h) => (
            <div key={h.id} className="gl-row gl-row--line">
              <span className="gl-chipicon gl-chipicon--ok"><Icon name="check" size={18} /></span>
              <span style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 15.5 }}>{h.title ? (t.content.dayTitles[h.title] ?? h.title) : t.stats.workoutFallback}</b><span className="gl-note" style={{ display: "block" }}>{formatDate(locale, `${h.date}T12:00:00Z`, { weekday: "short", month: "short", day: "numeric" })}</span></span>
              <span className="gl-note">{t.common.min(h.minutes)}</span>
            </div>
          ))}
        </section>
      </div>

      <Sheet open={weighing} onClose={() => setWeighing(false)} title={t.stats.addWeighIn}>
        <form style={{ display: "grid", gap: 14 }} onSubmit={(e) => { e.preventDefault(); run(async () => { await addWeighIn(toKg(typed, p.unit)); setWeighing(false); }); }}>
          <label style={{ display: "grid", gap: 6 }}><span className="gl-note">{t.stats.bodyWeight} ({unit})</span><input className="gl-field" style={{ fontSize: 26, fontWeight: 800 }} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value.replace(",", ".").replace(/[^\d.]/g, "").slice(0, 6))} /></label>
          <button type="submit" className="gl-btn gl-btn--main" disabled={busy || !(toKg(typed, p.unit) >= 20 && toKg(typed, p.unit) <= 500)}>{busy ? t.common.saving : t.common.save}</button>
        </form>
      </Sheet>
    </main>
  );
}

function Progression({ series, unit }: { series: Props["progression"]; unit: UnitPref }) {
  const { locale, t } = useI18n();
  const [slug, setSlug] = useState(series[0].slug);
  const active = series.find((s) => s.slug === slug) ?? series[0];
  const { points } = active;
  const gain = showWeight(points.at(-1)!.kg, unit) - showWeight(points[0].kg, unit);
  const day = (at: string) => formatDate(locale, at, { month: "short", day: "numeric" });
  return (
    <section className="gl-surf">
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <h2 style={h2}>{t.stats.loadingProgression}</h2>
        <b dir="ltr" style={{ color: gain > 0 ? "var(--green)" : "var(--ink-dim)", fontVariantNumeric: "tabular-nums" }}>{gain > 0 ? "+" : ""}{gain} {unitLabel(unit, t)}</b>
      </div>
      <p className="gl-note" style={{ margin: "2px 0 12px" }}>{t.stats.topSetPerSession}</p>
      <div className="gl-chips gl-chips--scroll" role="group" aria-label={t.stats.loadingProgression} style={{ marginInline: -16, paddingInline: 16 }}>
        {series.map((s) => <button key={s.slug} type="button" className="gl-chip" aria-pressed={s.slug === active.slug} onClick={() => setSlug(s.slug)}>{s.name}</button>)}
      </div>
      {/* Time runs left to right in every language (docs/I18N.md §6). */}
      <div dir="ltr" style={{ marginTop: 14 }}>
        <Chart key={active.slug} points={points} unit={unit} label={t.stats.chartLabel(active.name, weightText(points[0].kg, unit, t), weightText(points.at(-1)!.kg, unit, t))} />
        <div className="gl-note" style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 12.5 }}><span>{day(points[0].at)}</span><span>{t.stats.sessionsCount(points.length)}</span><span>{day(points.at(-1)!.at)}</span></div>
      </div>
    </section>
  );
}

function Chart({ points, unit, label }: { points: { at: string; kg: number }[]; unit: UnitPref; label: string }) {
  const { t } = useI18n();
  const W = 320, H = 122, TOP = 24, LOW = 10, SIDE = 9;
  const kgs = points.map((p) => p.kg);
  const best = Math.max(...kgs);
  const pad = Math.max(2.5, (best - Math.min(...kgs)) * 0.18);
  const [min, max] = [Math.min(...kgs) - pad, best + pad];
  const x = (i: number) => SIDE + (i / Math.max(1, points.length - 1)) * (W - 2 * SIDE);
  const y = (v: number) => TOP + (1 - (v - min) / (max - min)) * (H - TOP - LOW);
  const top = kgs.indexOf(best);
  const line = points.map((p, i) => `${x(i)},${y(p.kg)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} style={{ display: "block", width: "100%", height: "auto" }}>
      {[0.2, 0.55, 0.9].map((f) => <line key={f} x1={0} x2={W} y1={TOP + f * (H - TOP - LOW)} y2={TOP + f * (H - TOP - LOW)} stroke="rgba(255,255,255,.09)" />)}
      <polygon points={`${line} ${x(points.length - 1)},${H} ${x(0)},${H}`} fill="rgba(61,139,253,.14)" style={{ animation: "chart-fade .7s ease .35s backwards" }} />
      <polyline points={line} fill="none" stroke="var(--blue)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} style={{ animation: "chart-draw .9s var(--ease-structural) forwards" }} />
      {points.map((p, i) => (i === top || points.length <= 16) && <circle key={p.at} cx={x(i)} cy={y(p.kg)} r={i === top ? 4.5 : 3} fill={i === top ? "var(--amber)" : "var(--blue)"} stroke="#131a24" strokeWidth={1.5} style={{ transformBox: "fill-box", transformOrigin: "center", animation: `chart-dot .35s var(--ease-structural) ${0.15 + (i / points.length) * 0.7}s backwards` }} />)}
      <text x={Math.min(Math.max(x(top), 40), W - 40)} y={y(best) - 10} textAnchor="middle" fill="var(--amber)" fontSize={12} fontWeight={700}>{t.stats.prLabel(weightText(best, unit, t))}</text>
    </svg>
  );
}

function WeightLine({ data, goal }: { data: number[]; goal: number | null }) {
  const all = goal ? [...data, goal] : data;
  const [min, max] = [Math.min(...all) - 1, Math.max(...all) + 1];
  const W = 320, H = 72;
  const x = (i: number) => 5 + (i / (data.length - 1)) * (W - 10);
  const y = (v: number) => H - ((v - min) / (max - min)) * H + 4;
  return (
    <svg viewBox={`0 0 ${W} ${H + 8}`} aria-hidden style={{ display: "block", width: "100%", height: "auto", marginTop: 12 }}>
      {goal && <line x1={0} x2={W} y1={y(goal)} y2={y(goal)} stroke="var(--amber)" strokeWidth={1.5} strokeDasharray="5 5" opacity={0.75} />}
      <polyline points={data.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke="var(--blue)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(data.length - 1)} cy={y(data.at(-1)!)} r={4} fill="var(--blue-ink)" />
    </svg>
  );
}
