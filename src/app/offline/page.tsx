import type { Metadata } from "next";
import { getI18n } from "@/lib/i18n/server";

export const metadata: Metadata = { robots: { index: false } };

/** Shown by the service worker without a connection, so it must stand on its own. */
export default async function OfflinePage() {
  const { t } = await getI18n();
  return (
    <main className="ob" style={{ justifyContent: "center", textAlign: "center" }}>
      <span aria-hidden style={{ fontSize: 54 }}>📡</span>
      <h1 className="ob__title">{t.offline.title}</h1>
      <p className="ob__sub">{t.offline.body}</p>
      {/* A plain link on purpose: scripts may not have loaded. */}
      <a href="/today" className="gl-btn gl-btn--main">{t.offline.retry}</a>
    </main>
  );
}
