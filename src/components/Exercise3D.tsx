"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ExerciseDemo } from "@/components/ExerciseDemo";
import { Icon } from "@/components/glass/Icon";
import { Seg } from "@/components/glass/controls";
import { moveFor, shownMistake } from "@/lib/figure3d/moves";
import type { FigureScene } from "@/lib/figure3d/scene";
import { useI18n } from "@/lib/i18n/client";

/**
 * The 3D trainer: turn it with a finger, switch between the right way and the
 * most common mistake. three.js is downloaded only when one is on screen, and
 * a device without WebGL gets the drawn figure instead.
 */
export function Exercise3D({ slug, pattern, name, muscles, mistakes = [], shown, height = 280, bare = false }: {
  slug: string; pattern: string; name: string; muscles: readonly string[]; mistakes?: readonly string[]; shown?: readonly string[]; height?: number; bare?: boolean;
}) {
  const { t } = useI18n();
  const canvas = useRef<HTMLCanvasElement>(null);
  const figure = useRef<FigureScene | null>(null);
  const wanted = useRef({ playing: true, visible: true });
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [playing, setPlaying] = useState(true);
  const [wrong, setWrong] = useState(false);
  const move = useMemo(() => moveFor(slug, pattern), [slug, pattern]);
  const mistake = move ? shownMistake(move, mistakes) : null;
  const muscleKey = muscles.join();

  useEffect(() => {
    const el = canvas.current;
    if (!el || !move) return;
    let gone = false;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cleanups: (() => void)[] = [];
    import("@/lib/figure3d/scene").then(({ createFigure }) => {
      if (gone) return;
      const scene = createFigure(el, move, muscleKey.split(","), still);
      figure.current = scene;
      wanted.current.playing = !still;
      setPlaying(!still);
      setWrong(false);
      setState("ready");
      const sync = () => scene.setPlaying(wanted.current.playing && wanted.current.visible && !document.hidden);
      const seen = new IntersectionObserver(([entry]) => { wanted.current.visible = entry.isIntersecting; sync(); });
      const size = new ResizeObserver(() => scene.resize());
      seen.observe(el);
      size.observe(el);
      document.addEventListener("visibilitychange", sync);
      const lost = (e: Event) => { e.preventDefault(); if (!gone) setState("failed"); };
      el.addEventListener("webglcontextlost", lost);
      cleanups.push(() => { seen.disconnect(); size.disconnect(); document.removeEventListener("visibilitychange", sync); el.removeEventListener("webglcontextlost", lost); scene.dispose(); });
    }).catch(() => { if (!gone) setState("failed"); });
    return () => {
      gone = true;
      figure.current = null;
      cleanups.forEach((f) => f());
    };
  }, [move, muscleKey]);

  if (!move || state === "failed") return <ExerciseDemo pattern={pattern} />;

  const toggle = () => {
    wanted.current.playing = !playing;
    figure.current?.setPlaying(!playing);
    setPlaying(!playing);
  };
  return (
    <figure className="f3d" data-wrong={wrong || undefined} style={{ margin: 0 }}>
      <div className="f3d__stage" style={{ height }}>
        <canvas
          ref={canvas}
          role="img"
          aria-label={t.demo3d.label(name)}
          style={{ opacity: state === "ready" ? 1 : 0 }}
          onPointerDown={(e) => {
            const el = e.currentTarget;
            let at = { x: e.clientX, y: e.clientY };
            el.setPointerCapture(e.pointerId);
            const go = (ev: PointerEvent) => { figure.current?.turn(ev.clientX - at.x, ev.clientY - at.y); at = { x: ev.clientX, y: ev.clientY }; };
            const end = () => { el.removeEventListener("pointermove", go); el.removeEventListener("pointerup", end); el.removeEventListener("pointercancel", end); };
            el.addEventListener("pointermove", go);
            el.addEventListener("pointerup", end);
            el.addEventListener("pointercancel", end);
          }}
        />
        {state === "loading" && <span className="f3d__wait" aria-hidden />}
        {!bare && (
          <>
            <span className="f3d__hint" aria-hidden><Icon name="cube" size={14} />{t.demo3d.drag}</span>
            <button type="button" className="gl-iconbtn f3d__play" aria-label={playing ? t.demo3d.pause : t.demo3d.play} onClick={toggle}><Icon name={playing ? "pause" : "play"} size={18} /></button>
          </>
        )}
      </div>
      {!bare && mistake && (
        <>
          <Seg label={t.demo3d.view} value={wrong ? "wrong" : "right"} onChange={(v) => { setWrong(v === "wrong"); figure.current?.setWrong(v === "wrong"); }}
            items={[{ value: "right", label: t.demo3d.right }, { value: "wrong", label: t.demo3d.wrong }]} />
          <figcaption className="f3d__caption" aria-live="polite">{wrong ? <><Icon name="alert" size={16} />{shown?.[mistakes.indexOf(mistake!)] ?? mistake}</> : <><Icon name="check" size={16} />{t.demo3d.rightHint}</>}</figcaption>
        </>
      )}
    </figure>
  );
}
