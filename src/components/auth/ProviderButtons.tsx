"use client";

import { useEffect, useState } from "react";
import { toast } from "@/components/glass/controls";
import { APPLE_ON, linkWith, signInWith, type Provider } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n/client";

/** Google (and Apple, once set up). `link` keeps a guest's history under the new account. */
export function ProviderButtons({ link = false, next }: { link?: boolean; next?: string }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState<Provider | null>(null);
  // In the app the browser opens on top; coming back must not find dead buttons.
  useEffect(() => {
    const back = () => { if (document.visibilityState === "visible") setBusy(null); };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pageshow", back);
    return () => { document.removeEventListener("visibilitychange", back); window.removeEventListener("pageshow", back); };
  }, []);
  const go = async (provider: Provider) => {
    setBusy(provider);
    const ok = await (link ? linkWith(provider) : signInWith(provider, next)).catch(() => false);
    if (!ok) { setBusy(null); toast(t.common.failed, "bad"); }
  };
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {APPLE_ON && <button type="button" className="gl-btn gl-btn--wide auth-btn" disabled={busy !== null} onClick={() => go("apple")}><AppleMark />{busy === "apple" ? t.auth.opening : t.auth.apple}</button>}
      <button type="button" className="gl-btn gl-btn--wide auth-btn" disabled={busy !== null} onClick={() => go("google")}><GoogleMark />{busy === "google" ? t.auth.opening : t.auth.google}</button>
    </div>
  );
}

const GoogleMark = () => (
  <svg width={19} height={19} viewBox="0 0 18 18" aria-hidden>
    <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
    <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
    <path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.28-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z" />
    <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
  </svg>
);
const AppleMark = () => <svg width={19} height={19} viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M16.4 12.7c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.3 1.2 9.7.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.3.9-1.4 1.3-2.7 1.3-2.7s-2.600-1-2.600-4zM14 5.600c.7-.8 1.100-1.900 1-3-1 0-2.200.7-2.900 1.500-.6.7-1.200 1.800-1 2.900 1.100.1 2.200-.6 2.900-1.400z" /></svg>;
