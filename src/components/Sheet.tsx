"use client";

import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/lib/i18n/client";
import { Icon } from "@/components/glass/Icon";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),textarea,select,[tabindex]:not([tabindex="-1"])';

/**
 * iOS bottom sheet. Drag the grabber (or tap outside, press Escape, use ✕) to
 * close. It is a real dialog: focus moves in, stays in, and returns.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const { t } = useI18n();
  const id = useId();
  const [mounted, setMounted] = useState(false);
  const [shown, setShown] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- mount first, slide in on the next frame
      setMounted(true);
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(raf);
    }
    setShown(false);
    const timer = setTimeout(() => setMounted(false), 360);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open || !mounted) return;
    const before = document.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      // Only the topmost sheet answers.
      const sheets = document.querySelectorAll(".gl-sheet__panel");
      if (sheets[sheets.length - 1] !== panel.current) return;
      if (e.key === "Escape") closeRef.current();
      if (e.key !== "Tab") return;
      const items = [...panel.current!.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const [first, last] = [items[0], items[items.length - 1]];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === panel.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = scroll;
      before?.focus?.({ preventScroll: true });
    };
  }, [open, mounted]);

  const drag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = panel.current;
    if (!el) return;
    const start = { y: e.clientY, at: performance.now() };
    e.currentTarget.setPointerCapture(e.pointerId);
    el.style.transition = "none";
    const move = (ev: PointerEvent) => { el.style.transform = `translateY(${Math.max(0, ev.clientY - start.y)}px)`; };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      el.style.transition = "";
      el.style.transform = "";
      const dy = ev.clientY - start.y;
      if (dy > 110 || (dy > 30 && dy / (performance.now() - start.at) > 0.55)) closeRef.current();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  if (!mounted) return null;
  // In a portal: a transformed or blurred ancestor would trap position:fixed.
  return createPortal(
    <div className="gl-sheet" data-shown={shown || undefined}>
      <div className="gl-sheet__dim" onClick={onClose} />
      <div ref={panel} className="gl-sheet__panel" role="dialog" aria-modal="true" aria-labelledby={title ? id : undefined} tabIndex={-1}>
        <div className="gl-sheet__grab" onPointerDown={drag} />
        {title && (
          <div className="gl-sheet__head">
            <h2 id={id} className="gl-sheet__title">{title}</h2>
            <button type="button" className="gl-iconbtn" aria-label={t.common.close} onClick={onClose}><Icon name="close" size={18} /></button>
          </div>
        )}
        <div className="gl-sheet__body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
