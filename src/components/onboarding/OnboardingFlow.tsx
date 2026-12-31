"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { completeOnboarding } from "@/app/onboarding/actions";
import { AuthNotice } from "@/components/auth/AuthNotice";
import { ProviderButtons } from "@/components/auth/ProviderButtons";
import { Exercise3D } from "@/components/Exercise3D";
import { Icon } from "@/components/glass/Icon";
import { Seg, toast } from "@/components/glass/controls";
import { StatSlider } from "@/components/StatSlider";
import { Choices, DayPicker, GearPicker, PlacePicker } from "@/components/training/pickers";
import { continueAsGuest, signInWith } from "@/lib/auth-client";
import { weekdayDisplayOrder } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/client";
import { tapFeedback } from "@/lib/native";
import { generateWeek, type Equipment, type Goal } from "@/lib/plan/generate";
import { LEVELS, type Level } from "@/lib/plan/level";
import { heightText, weightText, type UnitPref, inchRows, poundRows } from "@/lib/units";
import { useRun } from "@/lib/use-run";
import { LIMITATIONS, type Gear } from "@/lib/validation";
import { HandleField } from "./HandleField";

const GOALS: Goal[] = ["build_muscle", "lose_weight", "get_stronger", "endurance", "stay_healthy"];
const STEPS = ["hello", "goal", "level", "place", "days", "limits", "body", "you", "ready"] as const;
type Step = (typeof STEPS)[number];
const DRAFT = "repup:onboarding";
const start = {
  goal: null as Goal | null, level: null as Level | null, place: null as Equipment | null, gear: [] as Gear[], days: [0, 2, 4], limits: [] as string[],
  age: 28, height: 172, weight: 72, unit: "metric" as UnitPref, target: null as number | null, name: "", handle: "", why: "",
};
type Draft = typeof start;

/**
 * Everything is answered before any account exists: at the end a person either
 * starts at once as a guest or signs in. Answers survive the trip to Google.
 */
export function OnboardingFlow({ account, name }: { account: "none" | "guest" | "member"; name: string }) {
  const { locale, t } = useI18n();
  const o = t.onboarding;
  const [step, setStep] = useState<Step>("hello");
  const [d, setD] = useState<Draft>({ ...start, name });
  const [taken, setTaken] = useState(false);
  const [busy, run] = useRun();
  const set = (part: Partial<Draft>) => setD((x) => ({ ...x, ...part }));

  // Pick up where the trip to Google interrupted.
  useEffect(() => {
    let saved: Partial<Draft> = {};
    try { saved = JSON.parse(localStorage.getItem(DRAFT) ?? "{}") as Partial<Draft>; } catch { /* a broken draft is no draft */ }
    const has = Boolean(saved.goal && saved.place);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage can only be read after hydration
    if (has) setD((x) => ({ ...x, ...saved, name: saved.name || x.name }));
    if (account !== "none") setStep(has ? "you" : "goal");
  }, [account]);
  useEffect(() => { if (d.goal) try { localStorage.setItem(DRAFT, JSON.stringify(d)); } catch { /* private mode */ } }, [d]);

  const leaving = useRef(false);
  useEffect(() => () => { if (leaving.current) try { localStorage.removeItem(DRAFT); } catch { /* private mode */ } }, []);

  const at = STEPS.indexOf(step);
  const go = (to: Step) => { tapFeedback(); setStep(to); window.scrollTo({ top: 0 }); };
  const next = () => go(STEPS[at + 1]);
  const back = () => go(STEPS[at - 1]);
  const week = useMemo(() => (d.goal ? generateWeek(d.goal, Array.from({ length: 7 }, (_, i) => d.days.includes(i)), d.level ?? "regular") : []), [d.goal, d.days, d.level]);
  const hint = d.days.length === 0 ? o.daysNone : o.daysHints[d.days.length > 5 ? "many" : d.days.length > 3 ? (d.level === "new" ? "newMany" : "split") : (["one", "two", "good"] as const)[d.days.length - 1]];
  // A target below a healthy weight for this height is not offered.
  const lowest = Math.max(35, Math.ceil(18.5 * (d.height / 100) ** 2));
  const wantsTarget = d.goal === "lose_weight" || d.goal === "build_muscle";
  const member = account === "member";

  const finish = () => run(async () => {
    if (account === "none" && !(await continueAsGuest())) {
      // Guest accounts are switched off in Supabase: signing in still works.
      toast(o.guestOff);
      await signInWith("google", "/onboarding");
      return;
    }
    const target = wantsTarget && d.target !== null ? Math.max(lowest, d.target) : null;
    const input = {
      handle: member ? d.handle : null, displayName: d.name.trim() || o.guestName, age: d.age, heightCm: Math.round(d.height), weightKg: d.weight, unitPref: d.unit, goal: d.goal!, experience: d.level ?? "regular", targetWeightKg: target,
      activeDays: Array.from({ length: 7 }, (_, i) => d.days.includes(i)), equipment: d.place!, gear: d.place === "basic" ? d.gear : [], limitations: d.limits, why: d.why.trim() || null,
    };
    leaving.current = true; // success navigates away, and with it goes the draft
    const result = await completeOnboarding(input);
    if (!result) return; // on the way to Today
    leaving.current = false;
    if (result.error === "taken") { setTaken(true); go("you"); } else toast(t.common.failed, "bad");
  });

  if (step === "hello") return (
    <main className="ob ob--hello">
      <AuthNotice />
      <div style={{ flex: 1, minHeight: 300, display: "grid" }}><Exercise3D bare slug="barbell-back-squat" pattern="squat" name={o.tagline} muscles={["Quads", "Glutes"]} height={360} /></div>
      <h1 className="ob__title" style={{ fontSize: 36, textAlign: "center" }}>{o.helloTitle}</h1>
      <p className="ob__sub" style={{ textAlign: "center", marginBottom: 22 }}>{o.helloBody}</p>
      <button type="button" className="gl-btn gl-btn--main gl-btn--wide" style={{ minHeight: 58, fontSize: 18 }} onClick={() => go("goal")}>{o.startFree}</button>
      <p className="gl-note" style={{ textAlign: "center", margin: "18px 0 10px" }}>{o.haveAccount}</p>
      <ProviderButtons next="/onboarding" />
      <Consent />
    </main>
  );

  const ready: Record<Exclude<Step, "hello">, boolean> = {
    goal: d.goal !== null, level: d.level !== null, place: d.place !== null, days: d.days.length > 0, limits: true, body: true, ready: true,
    you: d.name.trim().length > 0 && (!member || (d.handle.length >= 3 && !taken)),
  };
  return (
    <main className="ob">
      <AuthNotice />
      <div className="ob__top">
        {!(account !== "none" && step === "goal") && <button type="button" className="gl-iconbtn" aria-label={t.common.back} disabled={busy} onClick={back}><Icon name="back" flip /></button>}
        <div className="bar" role="progressbar" aria-label={o.progress} aria-valuemin={0} aria-valuemax={STEPS.length - 1} aria-valuenow={at} style={{ flex: 1 }}><span style={{ width: `${(at / (STEPS.length - 1)) * 100}%`, transition: "width .35s ease" }} /></div>
      </div>
      <div key={step} className="ob__body gl-rise">
        <h1 className="ob__title">{o.titles[step]}</h1>
        <p className="ob__sub">{o.subs[step]}</p>

        {step === "goal" && <Choices items={GOALS.map((g) => ({ value: g, title: t.profile.goals[g], body: o.goalBlurbs[g] }))} value={d.goal} onChange={(goal) => set({ goal, target: null })} />}
        {step === "level" && <Choices items={LEVELS.map((l) => ({ value: l, title: t.level.names[l], body: t.level.blurbs[l] }))} value={d.level} onChange={(level) => set({ level })} />}
        {step === "place" && <><PlacePicker value={d.place} onChange={(p) => set({ place: p as Equipment })} />{d.place === "basic" && <div className="gl-surf" style={{ marginTop: 14 }}><GearPicker value={d.gear} onChange={(g) => set({ gear: g as Gear[] })} /></div>}</>}
        {step === "days" && <div className="gl-surf" style={{ display: "grid", gap: 16 }}><DayPicker days={d.days} onChange={(days) => set({ days })} /><p style={{ margin: 0, textAlign: "center" }}><b style={{ fontSize: 26 }}>{d.days.length}</b> <span className="gl-note">{o.daysLabel}</span></p><p className="gl-note" style={{ margin: 0, textAlign: "center" }}>{hint}</p></div>}
        {step === "limits" && <><div className="gl-chips">{LIMITATIONS.map((l) => <button key={l} type="button" className="gl-chip" aria-pressed={d.limits.includes(l)} onClick={() => set({ limits: d.limits.includes(l) ? d.limits.filter((x) => x !== l) : [...d.limits, l] })}>{t.profile.limitTags[l] ?? l}</button>)}</div><p className="wp-note wp-note--warm" style={{ marginTop: 18 }}><Icon name="info" size={18} /><span>{o.medical}</span></p></>}
        {step === "body" && (
          <div className="gl-surf">
            <Seg label={t.profile.units} value={d.unit} onChange={(unit) => set({ unit })} items={[{ value: "metric", label: t.profile.metric }, { value: "imperial", label: t.profile.imperial }]} />
            <StatSlider label={t.profile.age} value={d.age} min={13} max={90} format={(v) => `${v} ${t.profile.yrs}`} onChange={(age) => set({ age })} />
            <StatSlider label={t.profile.height} value={d.height} min={120} max={220} format={(v) => heightText(v, d.unit, t.profile.cm)} options={d.unit === "imperial" ? inchRows(120, 220) : undefined} onChange={(height) => set({ height })} />
            <StatSlider label={t.profile.weight} value={d.weight} min={35} max={200} step={0.5} format={(v) => weightText(v, d.unit, t)} options={d.unit === "imperial" ? poundRows(35, 200) : undefined} onChange={(weight) => set({ weight })} />
            {wantsTarget && (d.target === null
              ? <button type="button" className="gl-btn gl-btn--wide" style={{ marginTop: 12 }} onClick={() => set({ target: Math.max(lowest, Math.round(d.weight * (d.goal === "lose_weight" ? 0.93 : 1.04))) })}><Icon name="target" size={18} />{o.addTarget}</button>
              : <StatSlider label={o.targetLabel} value={Math.max(lowest, d.target)} min={lowest} max={200} step={0.5} format={(v) => weightText(v, d.unit, t)} options={d.unit === "imperial" ? poundRows(lowest, 200) : undefined} onChange={(target) => set({ target })} />)}
          </div>
        )}
        {step === "you" && (
          <form id="ob-you" style={{ display: "grid", gap: 16 }} onSubmit={(e) => { e.preventDefault(); if (ready.you) next(); }}>
            <label style={{ display: "grid", gap: 6 }}><span className="gl-note">{o.displayNameLabel}</span><input className="gl-field" autoComplete="given-name" required maxLength={40} value={d.name} placeholder={o.displayNamePlaceholder} onChange={(e) => set({ name: e.target.value })} /></label>
            {member && <HandleField value={d.handle} taken={taken} onChange={(handle) => { setTaken(false); set({ handle }); }} />}
            <label style={{ display: "grid", gap: 6 }}><span className="gl-note">{o.whyLabel}</span><textarea className="gl-field" rows={3} maxLength={160} value={d.why} placeholder={t.profile.whyPlaceholder} onChange={(e) => set({ why: e.target.value })} /><span className="gl-note">{o.whyHint}</span></label>
          </form>
        )}
        {step === "ready" && (
          <>
            <div className="gl-surf gl-surf--flush">
              {weekdayDisplayOrder(locale).map((i) => week[i]).filter(Boolean).map((day) => (
                <div key={day.dayOfWeek} className="gl-row gl-row--line" style={{ minHeight: 54 }}>
                  <span style={{ width: 44, fontSize: 13, fontWeight: 800, color: "var(--ink-dim)" }}>{t.plan.dayShort[day.dayOfWeek]}</span>
                  <span style={{ flex: 1, fontWeight: day.isRestDay ? 500 : 700, color: day.isRestDay ? "var(--ink-dim)" : undefined }}>{day.isRestDay ? t.plan.restDay : (t.content.dayTitles[day.sessionTitle!] ?? day.sessionTitle)}</span>
                  {day.isRestDay ? <span style={{ color: "var(--ink-faint)" }}><Icon name="moon" size={17} /></span> : <span className="gl-note">{t.common.min(day.estDurationMin ?? 45)}</span>}
                </div>
              ))}
            </div>
            {account === "none" && <><p className="gl-note" style={{ textAlign: "center", margin: "18px 0 10px" }}>{o.orAccount}</p><ProviderButtons next="/onboarding" /></>}
            <Consent />
          </>
        )}
      </div>
      <div className="wp-foot">
        {step === "you" ? <button type="submit" form="ob-you" className="gl-btn gl-btn--main gl-btn--wide" disabled={!ready.you}>{o.continue}</button>
          : step === "ready" ? <button type="button" className="gl-btn gl-btn--main gl-btn--wide" disabled={busy} onClick={finish}>{busy ? o.settingUp : account === "none" ? o.startNoAccount : o.acceptPlan}</button>
            : <button type="button" className="gl-btn gl-btn--main gl-btn--wide" disabled={!ready[step]} onClick={next}>{step === "limits" && d.limits.length === 0 ? o.noLimits : o.continue}</button>}
      </div>
    </main>
  );
}

function Consent() {
  const { t } = useI18n();
  const [before, middle, after] = t.onboarding.consent;
  return <p className="gl-note" style={{ textAlign: "center", fontSize: 12.5, margin: "16px 0 0" }}>{before}<Link href="/legal/terms" className="link">{t.legal.titles.terms}</Link>{middle}<Link href="/legal/privacy" className="link">{t.legal.titles.privacy}</Link>{after}</p>;
}
