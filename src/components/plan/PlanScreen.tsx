"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { convertToRestDay, regenerateWeek, trainElsewhere } from "@/app/(tabs)/plan/actions";
import { GlassHeader, ProfileButton } from "@/components/glass/Header";
import { Icon } from "@/components/glass/Icon";
import { Seg } from "@/components/glass/controls";
import { Sheet } from "@/components/Sheet";
import type { PlanDay } from "@/lib/data";
import { weekdayDisplayOrder } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/client";
import { formatDate } from "@/lib/i18n/format";
import type { Equipment } from "@/lib/plan/generate";
import { addDays, weekdayOf } from "@/lib/time";
import { useRun } from "@/lib/use-run";

const PLACES: Equipment[] = ["full_gym", "basic", "park", "none"];

export function PlanScreen({ planName, days, today, completedDayIds, completedDates, place, name }: {
  planName: string; days: PlanDay[]; today: string; completedDayIds: string[]; completedDates: string[]; place: Equipment; name: string;
}) {
  const { locale, t } = useI18n();
  const [view, setView] = useState<"week" | "month">("week");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, run] = useRun();
  const todayIdx = weekdayOf(today);
  const order = weekdayDisplayOrder(locale);
  const titleOf = (d: PlanDay) => (d.session_title ? (t.content.dayTitles[d.session_title] ?? d.session_title) : t.stats.workoutFallback);
  const menu = days.find((d) => d.id === menuId) ?? null;

  return (
    <main className="gl-page">
      <GlassHeader eyebrow={view === "week" ? t.plan.thisWeek : t.plan.thisMonth} title={planName} actions={<><Link href="/library" className="gl-iconbtn" aria-label={t.plan.libraryAria}><Icon name="dumbbell" /></Link><ProfileButton name={name} /></>} />
      <div className="gl-stack">
        <Seg label={t.plan.viewLabel} value={view} onChange={setView} items={[{ value: "week", label: t.plan.week }, { value: "month", label: t.plan.month }]} />

        {view === "month" ? <Month days={days} done={completedDates} today={today} titleOf={titleOf} /> : (
          <>
            <section className="gl-surf gl-surf--flush">
              {order.map((i) => days.find((d) => d.day_of_week === i)).filter((d): d is PlanDay => !!d).map((d) => {
                const isToday = d.day_of_week === todayIdx;
                const done = completedDayIds.includes(d.id);
                const text = (
                  <>
                    <span style={{ width: 46, flex: "none", textAlign: "center", fontSize: 13, fontWeight: 800, color: isToday ? "var(--blue-ink)" : "var(--ink-dim)" }}>{t.plan.dayShort[d.day_of_week]}{isToday && <span style={{ display: "block", width: 5, height: 5, borderRadius: 9, background: "var(--blue)", margin: "4px auto 0" }} />}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <b style={{ display: "block", fontSize: 16, color: d.is_rest_day ? "var(--ink-dim)" : undefined, fontWeight: d.is_rest_day ? 600 : 700 }}>{d.is_rest_day ? t.plan.restDay : titleOf(d)}</b>
                      {!d.is_rest_day && <span className="gl-note">{t.common.min(d.est_duration_min ?? 45)} · {d.focus_muscles.map((m) => t.content.muscles[m] ?? m).join(", ")}{d.equipment && d.equipment !== place ? ` · ${t.places[d.equipment]}` : ""}</span>}
                    </span>
                    {done && <span className="gl-pill gl-pill--ok"><Icon name="check" size={14} />{t.today.completeLabel}</span>}
                    {d.is_rest_day && <span style={{ color: "var(--ink-faint)", marginInlineEnd: 8 }}><Icon name="moon" size={18} /></span>}
                  </>
                );
                return (
                  <div key={d.id} className="gl-row--line" style={{ display: "flex", alignItems: "center", background: isToday ? "rgba(61,139,253,.1)" : undefined }}>
                    {d.is_rest_day || done ? <div className="gl-row" style={{ flex: 1, minWidth: 0, paddingInlineStart: 10 }}>{text}</div> : <Link href={`/sessions/${d.id}`} className="gl-row" style={{ flex: 1, minWidth: 0, paddingInlineStart: 10 }}>{text}</Link>}
                    {!d.is_rest_day && !done && <button type="button" className="gl-iconbtn" style={{ marginInlineEnd: 10, background: "none", boxShadow: "none" }} aria-label={`${t.plan.dayOptionsAria}: ${t.plan.dayLong[d.day_of_week]}`} onClick={() => setMenuId(d.id)}><Icon name="more" /></button>}
                  </div>
                );
              })}
            </section>
            <button type="button" className="gl-btn" onClick={() => setConfirming(true)}><Icon name="swap" size={18} />{t.plan.regenerateWeek}</button>
          </>
        )}
      </div>

      <Sheet open={menu !== null} onClose={() => setMenuId(null)} title={menu ? titleOf(menu) : ""}>
        {menu && (
          <div style={{ display: "grid", gap: 14 }}>
            <div className="gl-surf gl-surf--flush">
              <Link href={`/workout/${menu.id}`} className="gl-row"><Icon name="play" />{t.plan.trainNow}</Link>
              <Link href={`/sessions/${menu.id}`} className="gl-row"><Icon name="edit" />{t.plan.editSession}</Link>
              <button type="button" className="gl-row" disabled={busy} onClick={() => { setMenuId(null); run(() => convertToRestDay(menu.id)); }}><Icon name="moon" />{t.plan.convertToRest}</button>
            </div>
            <div>
              <p className="gl-note" id="where" style={{ margin: "0 4px 8px", fontWeight: 700 }}>{t.plan.whereThisDay}</p>
              <div className="gl-chips" role="group" aria-labelledby="where">
                {PLACES.map((p) => <button key={p} type="button" className="gl-chip" disabled={busy} aria-pressed={(menu.equipment ?? place) === p} onClick={() => { if ((menu.equipment ?? place) !== p) { setMenuId(null); run(() => trainElsewhere(menu.id, p)); } }}>{t.places[p]}</button>)}
              </div>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={confirming} onClose={() => setConfirming(false)} title={t.plan.regenTitle}>
        <p className="gl-note" style={{ marginTop: 0, fontSize: 15 }}>{t.plan.regenBlurb}</p>
        <div style={{ display: "grid", gap: 10 }}>
          <button type="button" className="gl-btn gl-btn--main" disabled={busy} onClick={() => run(async () => { await regenerateWeek(); setConfirming(false); })}>{busy ? t.plan.regenerating : t.plan.regenerate}</button>
          <button type="button" className="gl-btn" onClick={() => setConfirming(false)}>{t.common.cancel}</button>
        </div>
      </Sheet>
    </main>
  );
}

/** The weekly plan laid over a calendar month; finished days are green. */
function Month({ days, done, today, titleOf }: { days: PlanDay[]; done: string[]; today: string; titleOf: (d: PlanDay) => string }) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const [offset, setOffset] = useState(0);
  const order = weekdayDisplayOrder(locale);
  const [y, m] = today.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + offset, 1)).toISOString().slice(0, 10);
  const count = new Date(Date.UTC(y, m + offset, 0)).getUTCDate();
  const lead = order.indexOf(weekdayOf(first));
  const doneSet = new Set(done);
  return (
    <section className="gl-surf" style={{ paddingInline: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <button type="button" className="gl-iconbtn" aria-label={t.plan.prevMonthAria} onClick={() => setOffset((o) => o - 1)}><Icon name="back" size={18} flip /></button>
        <h2 aria-live="polite" style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{formatDate(locale, `${first}T12:00:00Z`, { month: "long", year: "numeric" })}</h2>
        <button type="button" className="gl-iconbtn" aria-label={t.plan.nextMonthAria} onClick={() => setOffset((o) => o + 1)}><Icon name="next" size={18} flip /></button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", rowGap: 4 }}>
        {order.map((i) => <span key={i} aria-hidden style={{ textAlign: "center", fontSize: 12, fontWeight: 700, color: "var(--ink-faint)", paddingBottom: 6 }}>{t.today.weekLetters[i]}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const date = addDays(first, i);
          const day = days.find((d) => d.day_of_week === weekdayOf(date));
          const planned = !!day && !day.is_rest_day;
          const isDone = doneSet.has(date);
          const open = planned && !isDone && date >= today;
          const label = `${formatDate(locale, `${date}T12:00:00Z`, { day: "numeric", month: "long" })}: ${isDone ? t.plan.legendCompleted : planned ? titleOf(day!) : t.plan.restDay}`;
          return (
            <button key={date} type="button" disabled={!open} aria-label={label} onClick={() => router.push(`/sessions/${day!.id}`)} style={{ display: "grid", justifyItems: "center", gap: 4, minHeight: 46, alignContent: "center" }}>
              <span style={{ display: "grid", placeItems: "center", width: 33, height: 33, borderRadius: 99, fontSize: 14.5, fontWeight: date === today ? 800 : 600, fontVariantNumeric: "tabular-nums", background: isDone ? "rgba(48,209,88,.2)" : "none", boxShadow: date === today ? "inset 0 0 0 2px var(--blue)" : "none", color: isDone ? "var(--green)" : planned && date >= today ? "var(--ink)" : "var(--ink-faint)" }}>{i + 1}</span>
              <span style={{ width: 5, height: 5, borderRadius: 9, background: isDone ? "var(--green)" : open ? "var(--blue)" : "transparent" }} />
            </button>
          );
        })}
      </div>
      <div className="gl-note" style={{ display: "flex", justifyContent: "center", gap: 18, marginTop: 8 }}>
        {[["var(--blue)", t.plan.legendPlanned], ["var(--green)", t.plan.legendCompleted]].map(([c, l]) => <span key={l} style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 7, height: 7, borderRadius: 9, background: c }} />{l}</span>)}
      </div>
    </section>
  );
}
