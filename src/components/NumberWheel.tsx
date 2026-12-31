"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { tapFeedback } from "@/lib/native";

const ROW = 44; // keep in sync with .wheel__row in globals.css

/**
 * The iPhone number wheel. Real scrolling with snapping, so a flick feels
 * native; rows only tilt and fade. Reports the row it comes to rest on.
 */
export function NumberWheel({ label, options, value, format, onChange }: { label: string; options: number[]; value: number; format: (v: number) => string; onChange: (v: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const report = useRef(onChange);
  useEffect(() => { report.current = onChange; });
  const start = options.reduce((best, v, i) => (Math.abs(v - value) < Math.abs(options[best] - value) ? i : best), 0);
  const at = useRef(start);
  const told = useRef(start);

  const paint = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const middle = el.scrollTop / ROW;
    for (let i = Math.max(0, Math.floor(middle) - 5); i <= Math.min(el.children.length - 1, Math.ceil(middle) + 5); i++) {
      const off = i - middle;
      const row = el.children[i] as HTMLElement;
      row.style.transform = `perspective(500px) rotateX(${Math.max(-70, Math.min(70, off * -20))}deg)`;
      row.style.opacity = String(Math.max(0.12, 1 - Math.abs(off) * 0.34));
    }
  }, []);
  const tell = useCallback(() => {
    if (told.current === at.current) return;
    told.current = at.current;
    report.current(options[at.current]);
  }, [options]);

  useLayoutEffect(() => {
    if (box.current) box.current.scrollTop = at.current * ROW;
    paint();
  }, [paint]);
  // Closing the sheet mid-flick keeps the number under the band.
  const last = useRef(tell);
  useEffect(() => { last.current = tell; });
  useEffect(() => () => last.current(), []);

  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onScroll = () => {
    const el = box.current!;
    paint();
    const now = Math.max(0, Math.min(options.length - 1, Math.round(el.scrollTop / ROW)));
    if (now !== at.current) { at.current = now; tapFeedback(); }
    clearTimeout(settle.current);
    settle.current = setTimeout(tell, 110);
  };
  const go = (i: number) => box.current?.scrollTo({ top: Math.max(0, Math.min(options.length - 1, i)) * ROW, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const onKey = (e: KeyboardEvent) => {
    const to = { ArrowUp: at.current - 1, ArrowDown: at.current + 1, PageUp: at.current - 5, PageDown: at.current + 5, Home: 0, End: options.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    go(to);
  };

  return (
    <div className="wheel">
      <div ref={box} className="wheel__scroll" tabIndex={0} role="spinbutton" aria-label={label} aria-valuemin={options[0]} aria-valuemax={options[options.length - 1]} aria-valuenow={value} aria-valuetext={format(value)} onScroll={onScroll} onKeyDown={onKey}>
        {options.map((v, i) => <div key={v} className="wheel__row" aria-hidden="true" onClick={() => go(i)}>{format(v)}</div>)}
      </div>
    </div>
  );
}
