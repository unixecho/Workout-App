"use client";

import { useTransition } from "react";
import { setLocale } from "@/lib/i18n/actions";
import type { Locale } from "@/lib/i18n";

export function LanguageLink({ to }: { to: Locale }) {
  const [busy, start] = useTransition();
  return <button type="button" lang={to} className="ld-top__link" disabled={busy} onClick={() => start(() => setLocale(to))}>{to === "he" ? "עברית" : "English"}</button>;
}
