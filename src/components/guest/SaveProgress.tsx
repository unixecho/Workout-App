"use client";

import { ProviderButtons } from "@/components/auth/ProviderButtons";
import { Icon } from "@/components/glass/Icon";
import { useI18n } from "@/lib/i18n/client";

/** Shown to guests at the moments an account is worth having. */
export function SaveProgress({ reason }: { reason: "workout" | "today" | "friends" | "profile" }) {
  const { t } = useI18n();
  return (
    <section className="gl-surf gl-surf--accent">
      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 14 }}>
        <span className="gl-chipicon"><Icon name={reason === "friends" ? "friends" : "shield"} /></span>
        <div style={{ minWidth: 0 }}>
          <b style={{ fontSize: 16.5 }}>{t.guest.titles[reason]}</b>
          <p className="gl-note" style={{ margin: "2px 0 0" }}>{t.guest.bodies[reason]}</p>
        </div>
      </div>
      <ProviderButtons link />
    </section>
  );
}
