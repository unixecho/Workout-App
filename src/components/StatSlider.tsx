"use client";

import { useMemo, useState } from "react";
import { NumberWheel } from "@/components/NumberWheel";
import { Sheet } from "@/components/Sheet";
import { useI18n } from "@/lib/i18n/client";

/**
 * iOS-quality stat slider (STYLE.md motion bar): thin filled track, large
 * white thumb with :active scale, big tabular-nums readout. Value is always
 * the canonical metric number — `format` owns the display (so imperial is a
 * pure presentation concern). Tapping the readout opens an iPhone number wheel;
 * `options` lists its rows when they are not simply every step (pounds, inches).
 */
const THUMB = 28; // keep in sync with .stat-slider thumb width in globals.css

export function StatSlider({
  label,
  value,
  min,
  max,
  step = 1,
  format,
  options,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format: (v: number) => string;
  options?: number[];
  onChange: (v: number) => void;
}) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const rows = useMemo(() => options ?? Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step), [options, min, max, step]);
  const clamped = Math.min(max, Math.max(min, value));
  const frac = (clamped - min) / (max - min);
  // Align the fill edge with the thumb *center*, which the browser insets by
  // half the thumb width at each end — otherwise the colored portion drifts
  // out of ratio with the thumb near the extremes.
  const fillStop = `calc(${frac * 100}% + ${(0.5 - frac) * THUMB}px)`;
  return (
    <div style={{ padding: "12px 4px 6px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: "var(--ink-dim)" }}>{label}</div>
        <button type="button" className="stat-value" aria-haspopup="dialog" aria-label={`${label}: ${format(clamped)}`} onClick={() => setOpen(true)}>
          {format(clamped)}
          <svg width="10" height="16" viewBox="0 0 10 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 5.5 5 2.5l3 3M2 10.5l3 3 3-3" /></svg>
        </button>
      </div>
      <input
        type="range"
        className="stat-slider"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={clamped}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        style={{
          ["--track-fill" as string]: `linear-gradient(to ${locale === "he" ? "left" : "right"}, var(--blue) ${fillStop}, var(--fill-resting) ${fillStop})`,
        }}
      />
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <NumberWheel label={label} options={rows} value={clamped} format={format} onChange={onChange} />
        <button type="button" className="gl-btn gl-btn--main gl-btn--wide" style={{ marginTop: 16 }} onClick={() => setOpen(false)}>{t.common.done}</button>
      </Sheet>
    </div>
  );
}
