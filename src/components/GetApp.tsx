"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/glass/Icon";
import { useI18n } from "@/lib/i18n/client";
import { isNativeApp } from "@/lib/native";
import { APP_STORE_URL, PLAY_STORE_URL } from "@/lib/site";

interface InstallEvent extends Event { prompt: () => Promise<void> }
const KEY = "repup:get-app";

/**
 * Asks website visitors on a phone to take the app along: the store once it is
 * there, "add to home screen" until then. Closing it is remembered for a month.
 */
export function GetApp() {
  const { t } = useI18n();
  const [how, setHow] = useState<"ios" | "store" | "install" | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [event, setEvent] = useState<InstallEvent | null>(null);
  useEffect(() => {
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua);
    const android = /Android/.test(ua);
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    let closed = 0;
    try { closed = Number(localStorage.getItem(KEY) ?? 0); } catch { /* private mode */ }
    if (isNativeApp() || standalone || (!ios && !android) || Date.now() - closed < 30 * 86_400_000) return;
    const store = ios ? APP_STORE_URL : PLAY_STORE_URL;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- depends on the device, unknown on the server
    if (store) { setLink(store); setHow("store"); return; }
    if (ios) { setHow("ios"); return; }
    const onPrompt = (e: Event) => { e.preventDefault(); setEvent(e as InstallEvent); setHow("install"); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);
  if (!how) return null;
  const close = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* private mode */ } setHow(null); };
  return (
    <section className="gl-surf" style={{ display: "flex", alignItems: "center", gap: 12 }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a 40px static icon */}
      <img src="/icon-192.png" alt="" width={44} height={44} style={{ borderRadius: 11 }} />
      <div style={{ flex: 1, minWidth: 0 }}><b>{t.getApp.title}</b><span className="gl-note" style={{ display: "block" }}>{how === "ios" ? t.getApp.ios : t.getApp.body}</span></div>
      {how === "store" && link && <a className="gl-btn gl-btn--small gl-btn--soft" href={link}>{t.getApp.get}</a>}
      {how === "install" && <button type="button" className="gl-btn gl-btn--small gl-btn--soft" onClick={() => { void event?.prompt(); close(); }}>{t.getApp.get}</button>}
      <button type="button" className="gl-iconbtn" style={{ background: "none", boxShadow: "none", marginInlineEnd: -8 }} aria-label={t.common.close} onClick={close}><Icon name="close" size={17} /></button>
    </section>
  );
}
