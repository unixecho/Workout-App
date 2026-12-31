"use client";

import Link from "next/link";
import { useState } from "react";
import { regenerateWeek, trainElsewhere } from "@/app/(tabs)/plan/actions";
import { updateTraining } from "@/app/(tabs)/profile/actions";
import { FuelStrip } from "@/components/fuel/FuelStrip";
import { GlassHeader, ProfileButton } from "@/components/glass/Header";
import { Icon } from "@/components/glass/Icon";
import { toast } from "@/components/glass/controls";
import { GetApp } from "@/components/GetApp";
import { SaveProgress } from "@/components/guest/SaveProgress";
import { ReminderSync } from "@/components/ReminderSync";
import { ProgressRing } from "@/components/ProgressRing";
import { Sheet } from "@/components/Sheet";
import type { FuelItem } from "@/lib/coach/fuel";
import type { coachLine, Nudge } from "@/lib/coach/nudges";
import type { PlanDay } from "@/lib/data";
import { weekdayDisplayOrder } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/client";
import type { Equipment } from "@/lib/plan/generate";
import type { Level } from "@/lib/plan/level";
import { useRun } from "@/lib/use-run";

export type WeekTileState = "completed" | "today" | "upcoming" | "rest" | "missed";
const PLACES: Equipment[] = ["full_gym", "basic", "park", "none"];
const COACH_LOOK = { training: ["", "bolt"], streak: ["gl-surf--warm", "flame"], missed: ["gl-surf--warm", "target"], rest: ["", "moon"], done: ["gl-surf--ok", "check"] } as const;

export function TodayScreen(p: {
  name: string; dateLabel: string; streak: number; coach: ReturnType<typeof coachLine>; why: string | null; reminders: Nudge[];
  day: PlanDay | null; state: "todo" | "open" | "done"; minutes: number | null; exercisesDone: number; exercisesTotal: number;
  weekTiles: WeekTileState[]; weekNumbers: number[]; todayIdx: number; hour: number; place: Equipment; fuel: FuelItem[];
  badge: { name: string; toGo: number; frac: number } | null; feed: { id: string; name: string; text: string; when: string }[]; guestPrompt: boolean; isGuest: boolean; hasTrained: boolean; extra: PlanDay | null;
  offer: "up" | "ease" | null; level: Level;
}) {
  const { locale, t } = useI18n();
  const [moving, setMoving] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [busy, run] = useRun();
  const rest = !p.day || p.day.is_rest_day;
  const title = p.day?.session_title ? (t.content.dayTitles[p.day.session_title] ?? p.day.session_title) : "";
  const [tone, icon] = COACH_LOOK[p.coach.kind];

  return (
    <main className="gl-page">
      <GlassHeader eyebrow={p.dateLabel} title={t.today.greeting(p.name)} actions={
        <>
          <Link href="/stats" className="gl-pill gl-pill--warm" style={{ fontSize: 15, padding: "9px 12px" }}><Icon name="flame" size={17} /><span aria-hidden>{p.streak}</span><span className="sr-only">{t.player.streakNow(p.streak)}</span></Link>
          <ProfileButton name={p.name} />
        </>
      } />
      <ReminderSync nudges={p.reminders} hour={p.hour} />

      <div className="gl-stack">
        <section className={`gl-surf gl-rise ${tone}`} aria-label={t.coach.title}>
          <div style={{ display: "flex", gap: 12 }}>
            <span className={`gl-chipicon${tone.includes("warm") ? " gl-chipicon--warm" : tone.includes("ok") ? " gl-chipicon--ok" : ""}`}><Icon name={icon} /></span>
            <div style={{ minWidth: 0 }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, letterSpacing: "-.015em" }}>{p.coach.title}</h2>
              <p style={{ margin: "3px 0 0", fontSize: 15, lineHeight: 1.45, color: "var(--ink-dim)" }}>{p.coach.body}</p>
            </div>
          </div>
          {p.extra && <Link href={`/workout/${p.extra.id}`} className="gl-btn gl-btn--soft gl-btn--wide" style={{ marginTop: 14 }}><Icon name="play" size={18} />{t.plan.trainNow}</Link>}
        </section>

        {p.offer && !answered && (
          <section className="gl-surf gl-rise">
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>{p.offer === "up" ? t.level.upTitle : t.level.easeTitle}</h2>
            <p style={{ margin: "3px 0 14px", fontSize: 15, lineHeight: 1.45, color: "var(--ink-dim)" }}>{p.offer === "up" ? t.level.upBody : t.level.easeBody}</p>
            <div style={{ display: "flex", gap: 10 }}>
              <button type="button" className="gl-btn gl-btn--soft" style={{ flex: 1 }} disabled={busy} onClick={() => run(async () => { await updateTraining({ experience: p.offer === "up" ? "regular" : "returning" }); await regenerateWeek(true); setAnswered(true); toast(t.profile.weekRebuilt, "ok"); })}>{p.offer === "up" ? t.level.upYes : t.level.easeYes}</button>
              <button type="button" className="gl-btn" disabled={busy} onClick={() => { setAnswered(true); if (p.offer === "up") run(() => updateTraining({ experience: p.level })); }}>{t.level.upNo}</button>
            </div>
          </section>
        )}

        {!rest && (
          <section className="gl-surf gl-rise" style={{ animationDelay: ".05s" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              {p.state === "open" && <ProgressRing done={p.exercisesDone} total={p.exercisesTotal} size={64} />}
              <div style={{ minWidth: 0, flex: 1 }}>
                <span className={`gl-pill ${p.state === "todo" ? "gl-pill--accent" : "gl-pill--ok"}`}>{p.state === "done" ? t.today.completeLabel : p.state === "open" ? t.today.inProgressLabel : t.today.todaysWorkout}</span>
                <h2 style={{ margin: "8px 0 0", fontSize: 23, lineHeight: 1.2, fontWeight: 800, letterSpacing: "-.025em" }}>{title}</h2>
                <p className="gl-note" style={{ margin: "5px 0 0", fontSize: 14.5 }}>
                  {p.state === "open" ? t.today.exercisesLeft(Math.max(0, p.exercisesTotal - p.exercisesDone)) : `${t.today.exercisesCount(p.exercisesTotal)} · ${t.common.min(p.minutes ?? p.day!.est_duration_min ?? 45)}`}
                </p>
              </div>
            </div>
            {p.state !== "done" && (
              <>
                <div className="gl-chips" style={{ marginTop: 12 }}>{p.day!.focus_muscles.map((m) => <span key={m} className="gl-pill">{t.content.muscles[m] ?? m}</span>)}</div>
                <Link href={`/workout/${p.day!.id}`} className="gl-btn gl-btn--main gl-btn--wide" style={{ marginTop: 16, minHeight: 56, fontSize: 17 }}><Icon name="play" size={19} />{p.state === "open" ? t.today.resume : t.today.start}</Link>
                {p.state === "todo" && (
                  <button type="button" className="gl-btn gl-btn--wide" style={{ marginTop: 10 }} onClick={() => setMoving(true)}><Icon name="pin" size={18} />{t.places[p.place]}<span style={{ color: "var(--blue-ink)" }}>{t.today.change}</span></button>
                )}
              </>
            )}
          </section>
        )}

        {/* One request at a time: the account first, the app after it. */}
        {p.guestPrompt ? <SaveProgress reason="today" /> : p.hasTrained && <GetApp />}

        <FuelStrip items={p.fuel} />

        <section className="gl-surf" aria-label={t.today.thisWeek}>
          <h2 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700 }}>{t.today.thisWeek}</h2>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 4 }}>
            {weekdayDisplayOrder(locale).map((i) => (
              <div key={i} style={{ display: "grid", justifyItems: "center", gap: 7, flex: 1 }}>
                <span aria-hidden style={{ fontSize: 12.5, fontWeight: 700, color: i === p.todayIdx ? "var(--blue-ink)" : "var(--ink-faint)" }}>{t.today.weekLetters[i]}</span>
                <span className="wk" data-state={p.weekTiles[i]} data-today={i === p.todayIdx || undefined}>
                  <span className="sr-only">{`${t.plan.dayLong[i]}: ${t.today.tileStates[p.weekTiles[i]]}`}</span>
                  <span aria-hidden>{p.weekTiles[i] === "completed" ? <Icon name="check" size={18} weight={2.6} /> : p.weekTiles[i] === "rest" ? <Icon name="moon" size={16} /> : p.weekNumbers[i]}</span>
                </span>
              </div>
            ))}
          </div>
        </section>

        {p.badge && (
          <Link href="/badges" className="gl-surf">
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span className="gl-chipicon gl-chipicon--warm"><Icon name="trophy" /></span>
              <span style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 16 }}>{p.badge.name}</b><span className="gl-note" style={{ display: "block" }}>{t.today.workoutsToGo(p.badge.toGo)}</span></span>
              <span style={{ color: "var(--ink-faint)" }}><Icon name="next" size={18} flip /></span>
            </div>
            <div className="bar" style={{ marginTop: 12 }}><span style={{ width: `${Math.round(p.badge.frac * 100)}%`, background: "var(--amber)" }} /></div>
          </Link>
        )}

        {!p.isGuest && (
          <section className="gl-surf gl-surf--flush">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 8px 4px 16px" }} className="row-head">
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{t.today.friends}</h2>
              <Link href="/friends" className="gl-btn gl-btn--small" style={{ background: "none", boxShadow: "none", color: "var(--blue-ink)" }}>{t.today.seeAll}</Link>
            </div>
            {p.feed.length === 0 ? <p className="gl-note" style={{ margin: 0, padding: "2px 16px 16px" }}>{t.today.noActivity}</p> : p.feed.map((f) => (
              <div key={f.id} className="gl-row gl-row--line">
                <span className="gl-chipicon" style={{ borderRadius: 99, fontWeight: 800, fontSize: 15 }} aria-hidden>{f.name.slice(0, 1).toUpperCase()}</span>
                <span style={{ flex: 1, minWidth: 0 }}><b style={{ fontWeight: 700 }}>{f.name}</b><span className="gl-note" style={{ display: "block" }}>{f.text}</span></span>
                <span className="gl-note">{f.when}</span>
              </div>
            ))}
          </section>
        )}
      </div>

      <Sheet open={moving} onClose={() => setMoving(false)} title={t.today.whereTitle}>
        <p className="gl-note" style={{ marginTop: 0 }}>{t.today.whereBody}</p>
        <div className="gl-surf gl-surf--flush">
          {PLACES.map((place) => (
            <button key={place} type="button" className="gl-row" disabled={busy} aria-pressed={place === p.place}
              onClick={() => { setMoving(false); if (place !== p.place) run(() => trainElsewhere(p.day!.id, place)); }}>
              <span style={{ flex: 1 }}><b>{t.places[place]}</b><span className="gl-note" style={{ display: "block" }}>{t.placeBlurbs[place]}</span></span>
              {place === p.place && <span style={{ color: "var(--blue-ink)" }}><Icon name="check" /></span>}
            </button>
          ))}
        </div>
      </Sheet>
    </main>
  );
}
