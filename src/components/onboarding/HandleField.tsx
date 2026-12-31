"use client";

import { useEffect, useState } from "react";
import { cleanHandle } from "@/lib/handle";
import { useI18n } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";

/** Handle with a live "is it free" answer. The database has the last word on save. */
export function HandleField({ value, onChange, taken }: { value: string; onChange: (v: string) => void; taken: boolean }) {
  const { t } = useI18n();
  const [checked, setChecked] = useState<{ handle: string; free: boolean } | null>(null);
  const long = value.length >= 3;
  useEffect(() => {
    if (value.length < 3) return;
    let gone = false;
    const timer = setTimeout(async () => {
      const { data, error } = await createClient().rpc("is_handle_available", { check_handle: value });
      if (!gone && !error) setChecked({ handle: value, free: data === true });
    }, 350);
    return () => { gone = true; clearTimeout(timer); };
  }, [value]);
  const free = !taken && checked?.handle === value ? checked.free : null;
  const bad = long && (taken || free === false);
  return (
    <label style={{ display: "grid", gap: 6 }}>
      <span className="gl-note">{t.onboarding.handleLabel}</span>
      <input className="gl-field" dir="ltr" autoCapitalize="none" autoCorrect="off" autoComplete="username" spellCheck={false} required minLength={3} maxLength={30} value={value} aria-invalid={bad} placeholder="your.name" onChange={(e) => onChange(cleanHandle(e.target.value))} />
      <span role="status" style={{ minHeight: 20, fontSize: 13.5, fontWeight: 600, color: bad ? "#ff8a80" : free ? "var(--green)" : "var(--ink-dim)" }}>{!long ? t.onboarding.handleHint : bad ? t.onboarding.handleTaken(value) : free ? t.onboarding.handleAvailable(value) : t.onboarding.handleChecking}</span>
    </label>
  );
}
