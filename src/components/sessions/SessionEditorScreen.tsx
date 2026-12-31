"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { GlassHeader } from "@/components/glass/Header";
import { Icon } from "@/components/glass/Icon";
import { Sheet } from "@/components/Sheet";
import { tapFeedback } from "@/lib/native";
import { useRun } from "@/lib/use-run";
import { useI18n } from "@/lib/i18n/client";
import { saveSession, swapExercise } from "@/app/sessions/[dayId]/actions";

export interface EditorExercise {
  id: string;
  exerciseId: string;
  name: string;
  muscles: string[];
  isWarmup: boolean;
  isCooldown: boolean;
  doseType: "reps" | "time";
  sets: number;
  repsMin: number | null;
  repsMax: number | null;
  seconds: number | null;
  restSeconds: number;
  warns: boolean;
}

export interface SwapOption {
  exerciseId: string;
  name: string;
  muscles: string[];
}

interface Props {
  dayId: string;
  dayName: string;
  title: string;
  usualMinutes: number;
  initialExercises: EditorExercise[];
  warmupOptions: SwapOption[];
  /** Session row id → exercises that train the same muscles with what is available. */
  swapOptions: Record<string, SwapOption[]>;
}

function doseSummary(e: EditorExercise, seconds: string): string {
  return e.doseType === "time" ? `${e.sets} × ${e.seconds}${seconds}` : `${e.sets} × ${e.repsMin}–${e.repsMax}`;
}

function estimate(list: EditorExercise[]): number {
  let secs = 0;
  for (const e of list) {
    const work = e.doseType === "time" ? (e.seconds ?? 30) : (e.repsMax ?? 10) * 3;
    secs += e.sets * work + e.restSeconds * Math.max(0, e.sets - 1) + 40;
  }
  return Math.max(5, Math.round(secs / 60));
}

// Long-press-then-drag reordering (FD §4). Pointer events only: hold a row
// ~400ms to lift it (scale + shadow, scroll locked), drag tracks the finger
// with direct transforms (no per-frame React work), siblings slide out of the
// way, release settles into the slot and marks the session dirty.
const LIFT_MS = 400;
const MOVE_TOLERANCE = 8;
const SETTLE = "transform .25s cubic-bezier(.2,.7,.3,1)";

interface DragState {
  id: string;
  ids: string[];
  from: number;
  to: number;
  startY: number;
  tops: number[];
  heights: number[];
}

export function SessionEditorScreen({ dayId, dayName, title: initialTitle, usualMinutes, initialExercises, warmupOptions, swapOptions }: Props) {
  const router = useRouter();
  const { t } = useI18n();
  const [title, setTitle] = useState(initialTitle);
  const [items, setItems] = useState(initialExercises);
  const [removed, setRemoved] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [swapOpen, setSwapOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [pending, run] = useRun();
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const rowEls = useRef(new Map<string, HTMLButtonElement>());
  const dragRef = useRef<DragState | null>(null);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressStart = useRef<{ id: string; x: number; y: number } | null>(null);
  const suppressClick = useRef(false);

  const open = items.find((i) => i.id === openId) ?? null;
  const minutes = useMemo(() => estimate(items), [items]);

  const patch = (id: string, p: Partial<EditorExercise>) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i)));
    setDirty(true);
  };

  const cancelPress = () => {
    if (pressTimer.current) {
      clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
    pressStart.current = null;
  };

  // Refs so the document-level listeners are stable identities we can always
  // detach, with no stale closures over `items` (the drag snapshot lives in
  // dragRef).
  const blockTouch = useRef((e: TouchEvent) => e.preventDefault());

  const onDragMove = useRef((e: PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const el = rowEls.current.get(d.id);
    if (!el) return;
    const dy = e.clientY - d.startY;
    el.style.transition = "";
    el.style.transform = `translateY(${dy}px) scale(1.03)`;

    const center = d.tops[d.from] + d.heights[d.from] / 2 + dy;
    let to = 0;
    for (let i = 0; i < d.ids.length; i++) {
      if (i === d.from) continue;
      if (center > d.tops[i] + d.heights[i] / 2) to++;
    }
    if (to === d.to) return;
    d.to = to;
    d.ids.forEach((id, i) => {
      if (id === d.id) return;
      const row = rowEls.current.get(id);
      if (!row) return;
      let shift = 0;
      if (i > d.from && i <= d.to) shift = -d.heights[d.from];
      else if (i < d.from && i >= d.to) shift = d.heights[d.from];
      row.style.transition = SETTLE;
      row.style.transform = shift ? `translateY(${shift}px)` : "";
    });
  });

  // One signal for every listener of a drag, so ending it can't miss one.
  const drag = useRef<AbortController | null>(null);
  const detachDragListeners = () => {
    drag.current?.abort();
    document.body.classList.remove("no-select");
  };

  const onDrop = () => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    detachDragListeners();

    // Glide the lifted row into its slot, then commit the new order and strip
    // every inline transform in the same paint so nothing jumps.
    let targetY = 0;
    if (d.to > d.from) for (let i = d.from + 1; i <= d.to; i++) targetY += d.heights[i];
    else for (let i = d.to; i < d.from; i++) targetY -= d.heights[i];
    const el = rowEls.current.get(d.id);
    if (el) {
      el.style.transition = SETTLE;
      el.style.transform = `translateY(${targetY}px) scale(1)`;
    }
    window.setTimeout(() => {
      for (const row of rowEls.current.values()) {
        row.style.transition = "";
        row.style.transform = "";
      }
      flushSync(() => {
        setDraggingId(null);
        if (d.to !== d.from) {
          setItems((prev) => {
            const next = [...prev];
            const [moved] = next.splice(d.from, 1);
            next.splice(d.to, 0, moved);
            return next;
          });
          setDirty(true);
        }
      });
    }, 260);
  };

  const lift = (id: string) => {
    pressTimer.current = null;
    const start = pressStart.current;
    if (!start || start.id !== id) return;
    const ids = items.map((i) => i.id);
    const from = ids.indexOf(id);
    if (from < 0) return;
    const tops: number[] = [];
    const heights: number[] = [];
    for (const rowId of ids) {
      const el = rowEls.current.get(rowId);
      tops.push(el?.offsetTop ?? 0);
      heights.push(el?.offsetHeight ?? 0);
    }
    dragRef.current = { id, ids, from, to: from, startY: start.y, tops, heights };
    suppressClick.current = true;
    setDraggingId(id);
    const el = rowEls.current.get(id);
    if (el) {
      el.style.transition = "transform .18s ease";
      el.style.transform = "scale(1.03)";
    }
    tapFeedback();
    const { signal } = (drag.current = new AbortController());
    document.addEventListener("touchmove", blockTouch.current, { passive: false, signal });
    document.addEventListener("pointermove", onDragMove.current, { signal });
    document.addEventListener("pointerup", onDrop, { signal });
    document.addEventListener("pointercancel", onDrop, { signal });
    document.body.classList.add("no-select");
  };

  useEffect(() => () => drag.current?.abort(), []);

  const onRowPointerDown = (id: string) => (e: React.PointerEvent) => {
    if (pending || dragRef.current) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    suppressClick.current = false;
    cancelPress();
    pressStart.current = { id, x: e.clientX, y: e.clientY };
    pressTimer.current = setTimeout(() => lift(id), LIFT_MS);
  };

  const onRowPointerMove = (e: React.PointerEvent) => {
    if (dragRef.current || !pressStart.current) return;
    const dx = e.clientX - pressStart.current.x;
    const dy = e.clientY - pressStart.current.y;
    if (dx * dx + dy * dy > MOVE_TOLERANCE * MOVE_TOLERANCE) cancelPress();
  };

  // Swap the warm-up in place. Persisted immediately (it's a whole-row change,
  // not a dose tweak), then reflected locally.
  const doSwap = (row: EditorExercise, opt: SwapOption) => {
    setItems((prev) => prev.map((i) => (i.id === row.id ? { ...i, exerciseId: opt.exerciseId, name: opt.name, muscles: opt.muscles, warns: false } : i)));
    setSwapOpen(false);
    run(() => swapExercise(row.id, opt.exerciseId), () => setItems((prev) => prev.map((i) => (i.id === row.id ? row : i))));
  };

  /** The same reordering without dragging: for keyboards and screen readers. */
  const moveBy = (id: string, by: -1 | 1) => {
    setItems((prev) => {
      const from = prev.findIndex((i) => i.id === id);
      const to = from + by;
      if (to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
    setDirty(true);
  };

  const save = () =>
    run(async () => {
      await saveSession(
        dayId,
        title === initialTitle ? null : title, // unchanged: keep the stored one, which other languages translate
        items.map((i, idx) => ({ id: i.id, order_index: idx, sets: i.sets, reps_min: i.repsMin, reps_max: i.repsMax, seconds: i.seconds, rest_seconds: i.restSeconds })),
        removed,
      );
      setDirty(false);
      router.push("/plan");
    });

  const at = open ? items.findIndex((i) => i.id === open.id) : -1;
  const options = open?.isWarmup ? warmupOptions : open ? (swapOptions[open.id] ?? []) : [];
  return (
    <main className="gl-page gl-page--bare" style={{ paddingBottom: "calc(120px + var(--safe-bottom))" }}>
      <GlassHeader back="/plan" eyebrow={`${dayName} · ${t.common.minutes(minutes)}`} title={t.plan.editSession} actions={dirty ? <span className="gl-pill gl-pill--accent" style={{ marginInlineEnd: 6 }}>{t.common.edited}</span> : undefined} />
      <div className="gl-stack">
        <label style={{ display: "grid", gap: 6 }}>
          <span className="sr-only">{t.editor.nameLabel}</span>
          <input className="gl-field" style={{ fontSize: 20, fontWeight: 800 }} maxLength={80} value={title} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} />
        </label>
        {minutes > usualMinutes + 10 && <p className="gl-note" style={{ margin: "0 4px", color: "var(--amber)" }}>{t.editor.longerThanUsual(minutes, usualMinutes)}</p>}
        <div className="gl-surf" style={{ padding: 0 }}>
          {items.map((e, i) => (
            <button
              key={e.id}
              type="button"
              className="gl-row"
              ref={(el) => {
                if (el) rowEls.current.set(e.id, el);
                else rowEls.current.delete(e.id);
              }}
              onClick={() => {
                if (suppressClick.current) {
                  suppressClick.current = false;
                  return;
                }
                setOpenId(e.id);
              }}
              onPointerDown={onRowPointerDown(e.id)}
              onPointerMove={onRowPointerMove}
              onPointerUp={() => { if (!dragRef.current) cancelPress(); }}
              onPointerCancel={() => { if (!dragRef.current) cancelPress(); }}
              onContextMenu={(ev) => ev.preventDefault()}
              style={{
                borderTop: i === 0 || draggingId === e.id ? "none" : undefined,
                touchAction: "pan-y", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none",
                ...(draggingId === e.id ? { position: "relative" as const, zIndex: 10, background: "#232d3d", borderRadius: 18, boxShadow: "0 10px 28px rgba(0,0,0,0.5)" } : null),
              }}
            >
              <span className={`gl-chipicon${e.isWarmup || e.isCooldown ? " gl-chipicon--warm" : ""}`}><Icon name={e.isWarmup || e.isCooldown ? "flame" : "dumbbell"} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 16, fontWeight: 700 }}>{e.name}{e.warns && <span role="img" aria-label={t.editor.adapted} style={{ color: "var(--amber)" }}><Icon name="shield" size={15} /></span>}</span>
                <span className="gl-note">{e.isWarmup ? t.editor.warmupPrefix : e.isCooldown ? t.editor.cooldownPrefix : ""}<bdi>{doseSummary(e, t.player.secondsSuffix)}</bdi></span>
              </span>
              <span style={{ color: "var(--ink-faint)" }}><Icon name="next" size={18} flip /></span>
            </button>
          ))}
        </div>
        <p className="gl-note" style={{ margin: "0 4px" }}>{t.editor.dragHint}</p>
        <Link href={`/library?pick=${dayId}`} className="gl-btn gl-btn--soft"><Icon name="plus" size={18} />{t.editor.addExercise}</Link>
      </div>

      <div className="wp-foot"><button type="button" className={`gl-btn gl-btn--wide${dirty ? " gl-btn--main" : ""}`} onClick={save} disabled={!dirty || pending || !title.trim()}>{pending ? t.common.saving : t.common.save}</button></div>

      <Sheet open={!!open && !swapOpen} onClose={() => setOpenId(null)} title={open?.name}>
        {open && (
          <div style={{ display: "grid", gap: 18 }}>
            <StepperRow label={t.editor.sets} value={open.sets} onChange={(v) => patch(open.id, { sets: Math.max(1, Math.min(8, v)) })} />
            {open.doseType === "reps" ? (
              <StepperRow label={t.editor.reps} display={`${open.repsMin}–${open.repsMax}`} value={open.repsMax ?? 10} onChange={(v) => { const max = Math.max(3, Math.min(30, v)); patch(open.id, { repsMax: max, repsMin: Math.max(1, max - 3) }); }} />
            ) : (
              <StepperRow label={t.editor.seconds} value={open.seconds ?? 30} step={5} onChange={(v) => patch(open.id, { seconds: Math.max(10, Math.min(600, v)) })} />
            )}
            <StepperRow label={t.editor.restBetweenSets} display={`${open.restSeconds}${t.player.secondsSuffix}`} value={open.restSeconds} step={15} onChange={(v) => patch(open.id, { restSeconds: Math.max(0, Math.min(300, v)) })} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <button type="button" className="gl-btn" disabled={at <= 0} onClick={() => moveBy(open.id, -1)}>{t.editor.moveUp}</button>
              <button type="button" className="gl-btn" disabled={at >= items.length - 1} onClick={() => moveBy(open.id, 1)}>{t.editor.moveDown}</button>
            </div>
            {options.length > 0 && <button type="button" className="gl-btn gl-btn--soft" onClick={() => setSwapOpen(true)}><Icon name="swap" size={18} />{open.isWarmup ? t.editor.swapWarmup : t.editor.swap}</button>}
            <button type="button" className="gl-btn gl-btn--bad" onClick={() => { setItems((prev) => prev.filter((i) => i.id !== open.id)); setRemoved((prev) => [...prev, open.id]); setDirty(true); setOpenId(null); }}><Icon name="trash" size={18} />{t.common.remove}</button>
          </div>
        )}
      </Sheet>

      <Sheet open={swapOpen} onClose={() => setSwapOpen(false)} title={open?.isWarmup ? t.editor.swapWarmup : t.editor.swap}>
        {open && (
          <>
            {!open.isWarmup && <p className="gl-note" style={{ marginTop: 0 }}>{t.editor.swapHint}</p>}
            <div className="gl-surf gl-surf--flush">
              {options.filter((o) => o.exerciseId !== open.exerciseId && !items.some((i) => i.exerciseId === o.exerciseId)).map((o) => (
                <button key={o.exerciseId} type="button" className="gl-row" onClick={() => doSwap(open, o)}>
                  <span style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 15.5 }}>{o.name}</b><span className="gl-note" style={{ display: "block" }}>{o.muscles.filter((m) => m !== "Warmup").slice(0, 3).map((m) => t.content.muscles[m] ?? m).join(" · ")}</span></span>
                  <span style={{ color: "var(--blue-ink)" }}><Icon name="swap" size={18} /></span>
                </button>
              ))}
            </div>
          </>
        )}
      </Sheet>
    </main>
  );
}

function StepperRow({ label, value, display, step = 1, onChange }: { label: string; value: number; display?: string; step?: number; onChange: (v: number) => void }) {
  const { t } = useI18n();
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      <span style={{ fontSize: 16, fontWeight: 600 }}>{label}</span>
      <div dir="ltr" style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button type="button" className="gl-iconbtn" style={{ width: 46, height: 46 }} aria-label={t.editor.less(label)} onClick={() => { tapFeedback(); onChange(value - step); }}><Icon name="minus" /></button>
        <span aria-live="polite" style={{ fontSize: 22, fontWeight: 800, fontVariantNumeric: "tabular-nums", minWidth: 66, textAlign: "center" }}>{display ?? value}</span>
        <button type="button" className="gl-iconbtn gl-iconbtn--accent" style={{ width: 46, height: 46 }} aria-label={t.editor.more(label)} onClick={() => { tapFeedback(); onChange(value + step); }}><Icon name="plus" /></button>
      </div>
    </div>
  );
}
