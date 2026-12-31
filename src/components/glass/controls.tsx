"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { SegmentedControl, Switch } from "glisse";
import { useI18n } from "@/lib/i18n/client";
import { isRtl } from "@/lib/i18n";
import { tapFeedback } from "@/lib/native";
import { Icon } from "./Icon";
import { settleGlass } from "./motion";

/**
 * glisse places its thumb by physical left/right, so in Hebrew the control
 * sits in an LTR box with its items reversed: it then reads right to left.
 * Its width comes from --lg-tab-width; stretching the box would leave the
 * thumb beside its segment.
 */
export function Seg<T extends string>({ label, items, value, onChange }: { label: string; items: { value: T; label: ReactNode }[]; value: T; onChange: (value: T) => void }) {
  const { locale } = useI18n();
  return (
    <div dir="ltr" className="gl-seg">
      <SegmentedControl
        aria-label={label}
        items={isRtl(locale) ? [...items].reverse() : items}
        value={value}
        onValueChange={(v) => {
          settleGlass();
          tapFeedback();
          onChange(v as T);
        }}
        style={{ "--lg-tab-width": `calc(100cqw / ${items.length})` } as CSSProperties}
      />
    </div>
  );
}

export function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <span dir="ltr" className="gl-switch">
      <Switch aria-label={label} checked={on} onCheckedChange={(v) => { tapFeedback(); onChange(v); }} />
    </span>
  );
}

export type ToastTone = "ok" | "bad" | "info";
const TOAST = "repup:toast";
/** The one way to tell the person what happened, from any client code. */
export function toast(message: string, tone: ToastTone = "info") {
  if (typeof window !== "undefined" && message) window.dispatchEvent(new CustomEvent(TOAST, { detail: { message: message.slice(0, 200), tone } }));
}

export function Toaster() {
  const [items, setItems] = useState<{ id: number; message: string; tone: ToastTone }[]>([]);
  useEffect(() => {
    let seq = 0;
    const timers = new Set<number>();
    const onToast = (e: Event) => {
      const detail = (e as CustomEvent<{ message: string; tone: ToastTone }>).detail;
      const id = ++seq;
      setItems((list) => [...list.slice(-1), { ...detail, id }]);
      timers.add(window.setTimeout(() => setItems((list) => list.filter((i) => i.id !== id)), detail.tone === "bad" ? 5000 : 3200));
    };
    window.addEventListener(TOAST, onToast);
    return () => {
      window.removeEventListener(TOAST, onToast);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);
  const draw = (tones: ToastTone[]) => items.filter((i) => tones.includes(i.tone)).map((i) => (
    <span key={i.id} className={`gl-toast gl-toast--${i.tone}`}><Icon name={i.tone === "ok" ? "check" : i.tone === "bad" ? "alert" : "info"} size={18} />{i.message}</span>
  ));
  return (
    <div className="gl-toasts">
      <div role="status" aria-live="polite" style={{ display: "contents" }}>{draw(["ok", "info"])}</div>
      <div role="alert" style={{ display: "contents" }}>{draw(["bad"])}</div>
    </div>
  );
}
