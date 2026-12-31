"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { updateIdentity } from "@/app/(tabs)/profile/actions";
import { HandleField } from "@/components/onboarding/HandleField";
import { cleanHandle } from "@/lib/handle";
import { useI18n } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { useRun } from "@/lib/use-run";

export function WelcomeScreen({ name: before, email }: { name: string; email: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [name, setName] = useState(before);
  const [handle, setHandle] = useState(cleanHandle(email.split("@")[0]));
  const [taken, setTaken] = useState(false);
  const [busy, run] = useRun();
  // The old token still says "guest"; database rules read it from there.
  useEffect(() => { void createClient().auth.refreshSession(); }, []);
  return (
    <main className="ob">
      <div className="ob__body gl-rise" style={{ paddingTop: 40 }}>
        <span aria-hidden style={{ fontSize: 54 }}>🎉</span>
        <h1 className="ob__title">{t.guest.welcomeTitle}</h1>
        <p className="ob__sub">{t.guest.welcomeBody}</p>
        <form id="welcome" style={{ display: "grid", gap: 16 }} onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const r = await updateIdentity(name, handle);
            if (r.ok) { router.replace("/today"); router.refresh(); } else setTaken(true);
          });
        }}>
          <label style={{ display: "grid", gap: 6 }}><span className="gl-note">{t.onboarding.displayNameLabel}</span><input className="gl-field" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <HandleField value={handle} taken={taken} onChange={(v) => { setTaken(false); setHandle(v); }} />
        </form>
      </div>
      <div className="wp-foot"><button type="submit" form="welcome" className="gl-btn gl-btn--main gl-btn--wide" disabled={busy || handle.length < 3 || !name.trim() || taken}>{busy ? t.common.saving : t.common.done}</button></div>
    </main>
  );
}
