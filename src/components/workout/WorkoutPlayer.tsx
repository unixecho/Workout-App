"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Glass } from "glisse";
import { completeWorkout, ensureWorkoutLog, rateWorkout, setExerciseLogged, type WorkoutResult } from "@/app/workout/[dayId]/actions";
import { Exercise3D } from "@/components/Exercise3D";
import { GlassHeader } from "@/components/glass/Header";
import { Icon } from "@/components/glass/Icon";
import { toast } from "@/components/glass/controls";
import { Sheet } from "@/components/Sheet";
import type { Suggestion } from "@/lib/coach/progression";
import { siteHost } from "@/lib/device";
import { useI18n } from "@/lib/i18n/client";
import { formatDate, formatNumber } from "@/lib/i18n/format";
import { isRtl } from "@/lib/i18n";
import { tapFeedback } from "@/lib/native";
import { drawCard, shareImage } from "@/lib/share";
import { showWeight, toKg, unitLabel, weightStep, weightText, type UnitPref } from "@/lib/units";
import { SaveProgress } from "@/components/guest/SaveProgress";

export interface PlayerExercise {
  id: string;
  exerciseId: string;
  slug: string;
  name: string;
  pattern: string;
  muscles: string[];
  formCue: string | null;
  mistakes: string[]; // English: the 3D trainer matches on it
  mistakesShown: string[];
  adaptation: string | null;
  isWarmup: boolean;
  isCooldown: boolean;
  isOptional: boolean;
  doseType: "reps" | "time";
  sets: number;
  repsMin: number | null;
  repsMax: number | null;
  seconds: number | null;
  restSeconds: number;
  weighted: boolean;
  suggestion: Suggestion | null; // null for warm-ups and cool-downs
  done: boolean;
}
/** One finished set, as stored in exercise_logs.sets_completed. Weight in kg. */
export type SetEntry = { reps?: number; seconds?: number; weight?: number };

interface Props { dayId: string; title: string; subtitle: string; exercises: PlayerExercise[]; existingLogId: string | null; unit: UnitPref; isGuest: boolean }

export function WorkoutPlayer({ dayId, title, subtitle, exercises, existingLogId, unit, isGuest }: Props) {
  const router = useRouter();
  const { t } = useI18n();
  const [done, setDone] = useState<Set<string>>(() => new Set(exercises.filter((e) => e.done).map((e) => e.id)));
  const [openId, setOpenId] = useState<string | null>(() => exercises.find((e) => !e.done)?.id ?? null);
  const [sets, setSets] = useState<Record<string, SetEntry[]>>({});
  const [weights, setWeights] = useState<Record<string, number | null>>({});
  const [rest, setRest] = useState<{ until: number; total: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [result, setResult] = useState<WorkoutResult | null>(null);
  const logId = useRef<string | null>(existingLogId);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  // ── Checkpoint: a refresh, a crash or a phone call never loses a set.
  const storageKey = `repup-checkpoint-${dayId}`;
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as { done?: string[]; weights?: Record<string, number>; setLogs?: Record<string, SetEntry[]> } | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage exists only in the browser
      if (saved?.setLogs) setSets(saved.setLogs);
      if (saved?.weights) setWeights(saved.weights);
    } catch { /* unreadable: start clean */ }
    setRestored(true);
  }, [storageKey]);
  useEffect(() => {
    if (!restored || result) return;
    try { localStorage.setItem(storageKey, JSON.stringify({ done: [...done], weights, setLogs: sets })); } catch { /* storage full */ }
  }, [restored, result, done, weights, sets, storageKey]);

  // ── The screen stays on while training.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const ask = () => { if (!document.hidden) navigator.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => undefined); };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => { document.removeEventListener("visibilitychange", ask); void lock?.release().catch(() => undefined); };
  }, []);

  /** Server writes run one after another, so a finish never overtakes a set. */
  const enqueue = useCallback((job: () => Promise<void>, undo?: () => void) => {
    const next = queue.current.then(job).catch(() => { undo?.(); toast(t.common.failed, "bad"); });
    queue.current = next;
    return next;
  }, [t]);
  const getLogId = async () => (logId.current ??= await ensureWorkoutLog(dayId));

  const required = exercises.filter((e) => !e.isOptional);
  const doneCount = required.filter((e) => done.has(e.id)).length;
  const left = required.length - doneCount;

  const weightOf = (e: PlayerExercise) => (e.id in weights ? weights[e.id] : (e.suggestion?.weight ?? null));
  const repsOf = (e: PlayerExercise) => e.suggestion?.reps ?? e.repsMin ?? e.repsMax ?? 10;

  function setComplete(e: PlayerExercise, value: boolean, entries: SetEntry[]) {
    setDone((d) => { const n = new Set(d); if (value) n.add(e.id); else n.delete(e.id); return n; });
    void enqueue(async () => { await setExerciseLogged(await getLogId(), e.exerciseId, value, entries); },
      () => setDone((d) => { const n = new Set(d); if (value) n.delete(e.id); else n.add(e.id); return n; }));
    if (value) {
      tapFeedback("success");
      const at = exercises.findIndex((x) => x.id === e.id);
      const next = [...exercises.slice(at + 1), ...exercises.slice(0, at)].find((x) => !done.has(x.id));
      setOpenId(next?.id ?? null);
    }
  }
  function logSet(e: PlayerExercise, entry: SetEntry) {
    const entries = [...(sets[e.id] ?? []), entry].slice(0, e.sets);
    setSets((s) => ({ ...s, [e.id]: entries }));
    tapFeedback();
    if (entries.length >= e.sets) {
      setRest(null);
      setComplete(e, true, entries);
    } else if (e.restSeconds > 0) setRest({ until: Date.now() + e.restSeconds * 1000, total: e.restSeconds });
  }
  function undoSet(e: PlayerExercise) {
    setSets((s) => ({ ...s, [e.id]: (s[e.id] ?? []).slice(0, -1) }));
    setRest(null);
    if (done.has(e.id)) setComplete(e, false, []);
  }
  /** "Mark complete": sets that were not logged count as done to the target. */
  function toggle(e: PlayerExercise) {
    if (done.has(e.id)) {
      setSets((s) => ({ ...s, [e.id]: [] }));
      setComplete(e, false, []);
      return;
    }
    const weight = weightOf(e);
    const target: SetEntry = e.doseType === "time" ? { seconds: e.seconds ?? 30 } : { reps: repsOf(e) };
    const entries = Array.from({ length: e.sets }, (_, i) => sets[e.id]?.[i] ?? (weight && e.weighted ? { ...target, weight } : target));
    setSets((s) => ({ ...s, [e.id]: entries }));
    setRest(null);
    setComplete(e, true, entries);
  }

  function finish() {
    setAsking(false);
    setFinishing(true);
    setRest(null);
    void enqueue(async () => {
      const res = await completeWorkout(await getLogId());
      try { localStorage.removeItem(storageKey); } catch { /* nothing to clear */ }
      tapFeedback("success");
      setResult(res);
    }).then(() => setFinishing(false));
  }

  return (
    <main className="gl-page gl-page--bare" style={{ paddingBottom: "calc(150px + var(--safe-bottom))" }}>
      <GlassHeader title={title} eyebrow={subtitle} close="/today" actions={<span className="gl-pill gl-pill--accent" style={{ marginInlineEnd: 8 }} aria-label={t.player.doneOf(doneCount, required.length)}>{doneCount}/{required.length}</span>}>
        <div className="wp-bar" aria-hidden><span style={{ transform: `scaleX(${required.length ? doneCount / required.length : 0})` }} /></div>
      </GlassHeader>

      <div className="gl-stack">
        {exercises.map((e) => {
          const open = openId === e.id;
          const isDone = done.has(e.id);
          const soft = e.isWarmup || e.isCooldown;
          return (
            <section key={e.id} className={`gl-surf gl-surf--flush${isDone ? " gl-surf--ok" : ""}`}>
              <button type="button" className="gl-row" aria-expanded={open} aria-controls={`x-${e.id}`} onClick={() => setOpenId(open ? null : e.id)}>
                <span className={`gl-chipicon${isDone ? " gl-chipicon--ok" : soft ? " gl-chipicon--warm" : ""}`}><Icon name={isDone ? "check" : soft ? "flame" : "dumbbell"} /></span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 16.5, fontWeight: 700, letterSpacing: "-0.01em" }}>{e.name}</span>
                  <span style={{ display: "block", fontSize: 13, color: "var(--ink-dim)", marginTop: 2 }}>
                    {e.isWarmup ? t.editor.warmupPrefix : e.isCooldown ? t.editor.cooldownPrefix : ""}
                    <bdi>{e.sets} × {e.doseType === "time" ? `${e.seconds}${t.player.secondsSuffix}` : `${e.repsMin}–${e.repsMax}`}</bdi>
                    {e.isOptional ? t.player.optionalSuffix : ""}
                  </span>
                </span>
                <span style={{ color: "var(--ink-faint)", transition: "transform .3s cubic-bezier(.32,.72,0,1)", transform: open ? "rotate(90deg)" : "none" }}><Icon name="next" size={18} flip={!open} /></span>
              </button>
              <div id={`x-${e.id}`} className="wp-fold" data-open={open || undefined} inert={!open}>
                <div>
                  {open && (
                    <div className="wp-body">
                      <Exercise3D slug={e.slug} pattern={e.pattern} name={e.name} muscles={e.muscles} mistakes={e.mistakes} shown={e.mistakesShown} />
                      {e.suggestion && <Coaching e={e} unit={unit} />}
                      {e.doseType === "reps" ? (
                        <SetLogger e={e} isDone={isDone} logged={sets[e.id] ?? []} unit={unit} weight={weightOf(e)} startReps={repsOf(e)}
                          onWeight={(kg) => setWeights((w) => ({ ...w, [e.id]: kg }))} onLog={(entry) => logSet(e, entry)} onUndo={() => undoSet(e)} />
                      ) : (
                        <SetTimer e={e} isDone={isDone} logged={sets[e.id] ?? []} onLog={(entry) => logSet(e, entry)} onUndo={() => undoSet(e)} />
                      )}
                      {e.adaptation && <div className="wp-note wp-note--warm"><Icon name="shield" size={18} /><span><b>{t.player.forYou}</b>{e.adaptation}</span></div>}
                      {e.formCue && <div className="wp-note"><Icon name="target" size={18} /><span><b>{t.player.form}</b>{e.formCue}</span></div>}
                      {e.mistakesShown.length > 0 && <div className="wp-note wp-note--warm"><Icon name="alert" size={18} /><span><b>{t.player.watchFor}</b><ul>{e.mistakesShown.map((m) => <li key={m}>{m}</li>)}</ul></span></div>}
                      <button type="button" className={`gl-btn gl-btn--wide${isDone ? " gl-btn--ok" : ""}`} onClick={() => toggle(e)}>{isDone ? <><Icon name="undo" size={18} />{t.player.notDone}</> : <><Icon name="check" size={18} />{t.player.markComplete}</>}</button>
                    </div>
                  )}
                </div>
              </div>
            </section>
          );
        })}
        <p className="gl-note" style={{ textAlign: "center", padding: "4px 18px" }}>{t.player.safetyNote}</p>
      </div>

      <div className="wp-foot">
        {rest && <RestTimer key={rest.until - rest.total} rest={rest} onMore={() => setRest((r) => r && { ...r, until: r.until + 15_000 })} onEnd={() => setRest(null)} />}
        <button type="button" className={`gl-btn gl-btn--wide${left === 0 ? " gl-btn--main" : ""}`} disabled={finishing || done.size === 0} onClick={() => (left === 0 ? finish() : setAsking(true))}>
          {finishing ? t.common.saving : t.player.finish}
        </button>
      </div>

      <Sheet open={asking} onClose={() => setAsking(false)} title={t.player.finishEarlyTitle}>
        <p className="gl-note" style={{ marginTop: 0 }}>{t.player.finishEarlyBody(left)}</p>
        <div style={{ display: "grid", gap: 10 }}>
          <button type="button" className="gl-btn gl-btn--main" onClick={() => setAsking(false)}>{t.player.keepGoing}</button>
          <button type="button" className="gl-btn" onClick={finish}>{t.player.finishAnyway}</button>
        </div>
      </Sheet>

      {result && <Finished result={result} title={title} exercises={[...done].length} unit={unit} isGuest={isGuest} onRate={(n) => logId.current && void rateWorkout(logId.current, n).catch(() => undefined)} onDone={() => router.push("/today")} />}
    </main>
  );
}

/** What happened last time and what to try now, with the reason. */
function Coaching({ e, unit }: { e: PlayerExercise; unit: UnitPref }) {
  const { t, locale } = useI18n();
  const s = e.suggestion!;
  const show = (x: { weight: number | null; reps: number | null; seconds: number | null }) =>
    [x.weight ? weightText(x.weight, unit, t) : null, x.reps ? `${x.reps} ${t.player.repsUnit}` : x.seconds ? `${x.seconds}${t.player.secondsSuffix}` : null].filter(Boolean).join(" × ");
  return (
    <div className="wp-note" style={{ alignItems: "flex-start" }}>
      <Icon name="bolt" size={18} />
      <span>
        {s.last && <span style={{ display: "block", color: "var(--ink-dim)" }}>{t.player.lastTime(formatDate(locale, s.last.date, { day: "numeric", month: "short" }))} <bdi>{show(s.last)}</bdi></span>}
        {s.last && <b style={{ display: "block", color: "var(--ink)", fontSize: 15.5 }}>{t.player.today} <bdi>{show(s)}</bdi></b>}
        {t.player.reasons[s.reason === "first" && !e.weighted ? "first_bodyweight" : s.reason]}
      </span>
    </div>
  );
}

function SetChips({ e, logged, isDone, unit }: { e: PlayerExercise; logged: SetEntry[]; isDone: boolean; unit?: UnitPref }) {
  const { t } = useI18n();
  return (
    <div className="wp-sets" role="list" aria-label={t.player.setOf(Math.min(logged.length + 1, e.sets), e.sets)}>
      {Array.from({ length: e.sets }, (_, i) => {
        const s = logged[i];
        const text = s ? (s.seconds ? `${s.seconds}${t.player.secondsSuffix}` : s.weight && unit ? `${showWeight(s.weight, unit)}×${s.reps}` : `${s.reps}`) : `${i + 1}`;
        return <span role="listitem" key={i} dir="ltr" className={`wp-set${s || isDone ? " wp-set--done" : i === logged.length ? " wp-set--now" : ""}`}>{s || isDone ? "✓ " : ""}{text}</span>;
      })}
    </div>
  );
}

function SetLogger({ e, isDone, logged, unit, weight, startReps, onWeight, onLog, onUndo }: {
  e: PlayerExercise; isDone: boolean; logged: SetEntry[]; unit: UnitPref; weight: number | null; startReps: number;
  onWeight: (kg: number | null) => void; onLog: (entry: SetEntry) => void; onUndo: () => void;
}) {
  const { t } = useI18n();
  const [reps, setReps] = useState(startReps);
  // Typed text is kept as typed ("22." on the way to 22.5).
  const [draft, setDraft] = useState<string | null>(null);
  const step = weightStep(unit);
  const shown = weight ? showWeight(weight, unit) : 0;
  const nudge = (d: number) => { setDraft(null); tapFeedback(); const next = Math.max(0, Math.round((shown + d) / step) * step); onWeight(next > 0 ? toKg(next, unit) : null); };
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <SetChips e={e} logged={logged} isDone={isDone} unit={unit} />
      {!isDone && (
        <>
          {e.weighted && (
            <div className="wp-step" dir="ltr">
              <button type="button" aria-label={t.player.lessWeight} onClick={() => nudge(-step)}><Icon name="minus" /></button>
              <label>
                <input className="wp-num" inputMode="decimal" type="text" autoComplete="off" aria-label={t.player.weightIn(unitLabel(unit, t))} placeholder="0" value={draft ?? (shown || "")}
                  onChange={(ev) => {
                    const text = ev.target.value.replace(",", ".").replace(/[^\d.]/g, "").slice(0, 6);
                    setDraft(text);
                    const n = Number.parseFloat(text);
                    onWeight(n > 0 ? Math.min(1000, toKg(n, unit)) : null);
                  }}
                  onBlur={() => setDraft(null)} />
                <span className="wp-unit">{unitLabel(unit, t)}</span>
              </label>
              <button type="button" aria-label={t.player.moreWeight} onClick={() => nudge(step)}><Icon name="plus" /></button>
            </div>
          )}
          <div className="wp-step" dir="ltr">
            <button type="button" aria-label={t.player.fewerReps} onClick={() => { tapFeedback(); setReps((r) => Math.max(1, r - 1)); }}><Icon name="minus" /></button>
            <div aria-live="polite"><span className="wp-num" style={{ display: "block" }}>{reps}</span><span className="wp-unit">{t.player.repsUnit}</span></div>
            <button type="button" aria-label={t.player.moreReps} onClick={() => { tapFeedback(); setReps((r) => Math.min(200, r + 1)); }}><Icon name="plus" /></button>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            {logged.length > 0 && <button type="button" className="gl-btn" aria-label={t.player.undoSet} onClick={onUndo}><Icon name="undo" /></button>}
            <button type="button" className="gl-btn gl-btn--main" style={{ flex: 1 }} onClick={() => onLog(e.weighted && weight ? { reps, weight } : { reps })}>{t.player.logSet(logged.length + 1, e.sets)}</button>
          </div>
        </>
      )}
    </div>
  );
}

function SetTimer({ e, isDone, logged, onLog, onUndo }: { e: PlayerExercise; isDone: boolean; logged: SetEntry[]; onLog: (entry: SetEntry) => void; onUndo: () => void }) {
  const { t } = useI18n();
  const goal = e.suggestion?.seconds ?? e.seconds ?? 30;
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [left, setLeft] = useState(goal);
  const log = useRef(onLog);
  useEffect(() => { log.current = onLog; });
  useEffect(() => {
    if (!endsAt) return;
    const timer = window.setInterval(() => {
      const now = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setLeft(now);
      if (now === 0) {
        setEndsAt(null);
        setLeft(goal);
        tapFeedback("success");
        log.current({ seconds: goal });
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [endsAt, goal]);
  const spent = goal - left;
  const stop = () => { setEndsAt(null); setLeft(goal); if (spent > 0) onLog({ seconds: spent }); };
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <div style={{ display: "grid", gap: 12, justifyItems: "center" }}>
      <SetChips e={e} logged={logged} isDone={isDone} />
      {!isDone && (
        <>
          <div style={{ position: "relative", width: 150, height: 150, display: "grid", placeItems: "center" }}>
            <svg viewBox="0 0 100 100" width={150} height={150} style={{ position: "absolute", transform: "rotate(-90deg)" }} aria-hidden>
              <circle cx={50} cy={50} r={45} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth={6} />
              <circle cx={50} cy={50} r={45} fill="none" stroke="var(--green)" strokeWidth={6} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - left / goal} style={{ transition: "stroke-dashoffset .3s linear" }} />
            </svg>
            <span role="timer" dir="ltr" style={{ fontSize: 36, fontWeight: 800, letterSpacing: "-.03em", fontVariantNumeric: "tabular-nums" }}>{mm}</span>
          </div>
          <div style={{ display: "flex", gap: 10, width: "100%" }}>
            {logged.length > 0 && !endsAt && <button type="button" className="gl-btn" aria-label={t.player.undoSet} onClick={onUndo}><Icon name="undo" /></button>}
            {endsAt ? (
              <button type="button" className="gl-btn" style={{ flex: 1 }} onClick={stop}>{t.player.stopTimer}</button>
            ) : (
              <button type="button" className="gl-btn gl-btn--main" style={{ flex: 1 }} onClick={() => { tapFeedback(); setEndsAt(Date.now() + goal * 1000); }}><Icon name="play" size={18} />{t.player.startSet(logged.length + 1, e.sets)}</button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function RestTimer({ rest, onMore, onEnd }: { rest: { until: number; total: number }; onMore: () => void; onEnd: () => void }) {
  const { t } = useI18n();
  const [left, setLeft] = useState(rest.total);
  const end = useRef(onEnd);
  useEffect(() => { end.current = onEnd; });
  useEffect(() => {
    const tick = () => {
      const now = Math.ceil((rest.until - Date.now()) / 1000);
      setLeft(Math.max(0, now));
      if (now <= 0) { tapFeedback("success"); end.current(); }
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [rest.until]);
  return (
    <Glass className="wp-rest gl-rise">
      <span className="gl-note" style={{ fontWeight: 700 }}>{t.player.rest}</span>
      <b role="timer" dir="ltr">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b>
      <span style={{ flex: 1 }} />
      <button type="button" className="gl-btn gl-btn--small" dir="ltr" onClick={onMore}><span aria-hidden>+15{t.player.secondsSuffix}</span><span className="sr-only">{t.player.moreRest}</span></button>
      <button type="button" className="gl-btn gl-btn--small gl-btn--soft" onClick={onEnd}>{t.common.skip}</button>
    </Glass>
  );
}

function Finished({ result, title, exercises, unit, isGuest, onRate, onDone }: { result: WorkoutResult; title: string; exercises: number; unit: UnitPref; isGuest: boolean; onRate: (n: 1 | 2 | 3) => void; onDone: () => void }) {
  const { t, locale } = useI18n();
  const [effort, setEffort] = useState<number | null>(null);
  const [sharing, setSharing] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    box.current?.focus({ preventScroll: true });
    return () => { document.body.style.overflow = before; };
  }, []);
  const badges = result.newBadges.map((b) => ({ ...b, name: t.content.badges[b.key] ?? b.name, description: t.content.badgeDescriptions[b.key] ?? b.description }));
  const tiles = [
    { value: String(result.minutes), label: t.player.tileMinutes },
    { value: String(exercises), label: t.player.tileExercises },
    ...(result.reps ? [{ value: formatNumber(locale, result.reps), label: t.player.tileReps }] : []),
    ...(result.volumeKg ? [{ value: formatNumber(locale, showWeight(result.volumeKg, unit)), label: t.player.tileVolume(unitLabel(unit, t)) }] : []),
  ];
  async function share() {
    setSharing(true);
    try {
      const lines = [...(result.streak > 1 ? [`🔥 ${t.player.streakNow(result.streak)}`] : []), ...result.records.map((r) => `🏆 ${r.exercise} — ${weightText(r.weight, unit, t)}`), ...badges.map((b) => `🏅 ${b.name}`)];
      const how = await shareImage(await drawCard({ headline: title, tiles, lines, footer: t.share.footer(siteHost()), rtl: isRtl(locale) }), t.share.text(title));
      if (how === "saved") toast(t.share.saved, "ok");
    } catch { toast(t.common.failed, "bad"); }
    setSharing(false);
  }
  return (
    <div className="wp-done" role="dialog" aria-modal="true" aria-labelledby="done-title" tabIndex={-1} ref={box}>
      <div className="wp-done__in">
        <div className="gl-rise" style={{ textAlign: "center" }}>
          <span className="gl-chipicon gl-chipicon--ok" style={{ width: 84, height: 84, borderRadius: 99, margin: "0 auto 14px", boxShadow: "0 0 60px rgba(48,209,88,.45)" }}><Icon name="check" size={42} weight={2.6} /></span>
          <h2 id="done-title" style={{ margin: 0, fontSize: 29, fontWeight: 800, letterSpacing: "-.03em" }}>{t.player.workoutComplete}</h2>
          <p className="gl-note" style={{ margin: "4px 0 0", fontSize: 15 }}>{title}</p>
        </div>
        <div className="tiles gl-rise" style={{ animationDelay: ".08s" }}>{tiles.map((x) => <div className="tile" key={x.label}><b>{x.value}</b><span>{x.label}</span></div>)}</div>
        {result.late && <p className="wp-note" style={{ margin: 0 }}><Icon name="info" size={18} /><span>{t.offline.workoutSaved}</span></p>}
        {result.streak > 0 && <div className="gl-surf gl-surf--warm gl-rise" style={{ display: "flex", gap: 12, alignItems: "center", animationDelay: ".14s" }}><span className="gl-chipicon gl-chipicon--warm"><Icon name="flame" /></span><span><b>{t.player.streakNow(result.streak)}</b>{result.frozeDays > 0 && <span className="gl-note" style={{ display: "block" }}>{t.player.frozeDays(result.frozeDays)}</span>}</span></div>}
        {result.records.map((r) => <div key={r.exercise} className="gl-surf gl-surf--accent gl-rise" style={{ display: "flex", gap: 12, alignItems: "center", animationDelay: ".2s" }}><span className="gl-chipicon"><Icon name="trophy" /></span><span style={{ flex: 1 }}><span className="gl-note" style={{ display: "block" }}>{t.player.newRecord}</span><b>{r.exercise}</b></span><b dir="ltr">{weightText(r.weight, unit, t)}</b></div>)}
        {badges.map((b) => <div key={b.key} className="gl-surf gl-rise" style={{ display: "flex", gap: 12, alignItems: "center", animationDelay: ".26s" }}><span className="gl-chipicon gl-chipicon--ok" aria-hidden>🏅</span><span style={{ flex: 1 }}><b>{b.name}</b><span className="gl-note" style={{ display: "block" }}>{b.description}</span></span><span className="gl-pill gl-pill--ok">{t.player.newBadge}</span></div>)}
        <fieldset className="gl-surf gl-rise" style={{ border: 0, margin: 0, animationDelay: ".3s" }}>
          <legend className="sr-only">{t.player.effortTitle}</legend>
          <b aria-hidden>{t.player.effortTitle}</b>
          <p className="gl-note" style={{ margin: "2px 0 10px" }}>{effort ? t.player.effortThanks : t.player.effortHint}</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8 }}>
            {([1, 2, 3] as const).map((n) => <button key={n} type="button" className="gl-chip" style={{ paddingInline: 6 }} aria-pressed={effort === n} onClick={() => { setEffort(n); tapFeedback(); onRate(n); }}>{t.player.efforts[n - 1]}</button>)}
          </div>
        </fieldset>
        {isGuest && <SaveProgress reason="workout" />}
        <div style={{ display: "grid", gap: 10 }}>
          <button type="button" className="gl-btn gl-btn--soft" disabled={sharing} onClick={share}><Icon name="share" size={19} />{t.share.button}</button>
          <button type="button" className="gl-btn gl-btn--main" onClick={onDone}>{t.player.done}</button>
        </div>
      </div>
    </div>
  );
}
