"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { isNativeApp, platform } from "@/lib/native";

/** Only paths of our own site, whatever a link or a notification claims. */
export function ownPath(value: unknown): string | null {
  return typeof value === "string" && /^\/(?![/\\])[\w\-./?=&%]*$/.test(value) ? value : null;
}

/** Inside the installed app: the sign-in's way back, Android's back button, taps on reminders. */
export function NativeBridge() {
  const router = useRouter();
  useEffect(() => {
    if (!isNativeApp()) return;
    const stops: (() => void)[] = [];
    let gone = false;
    const keep = (handle: { remove: () => Promise<void> }) => { const stop = () => void handle.remove(); if (gone) stop(); else stops.push(stop); };
    void (async () => {
      const [{ App }, { Browser }, { LocalNotifications }, { SplashScreen }, { StatusBar, Style }] = await Promise.all([
        import("@capacitor/app"), import("@capacitor/browser"), import("@capacitor/local-notifications"), import("@capacitor/splash-screen"), import("@capacitor/status-bar"),
      ]);
      void SplashScreen.hide();
      void StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined);
      keep(await App.addListener("appUrlOpen", ({ url }) => {
        const link = new URL(url);
        // com.repup.app://auth/callback?code=… → the site's own callback, which trades the code for a session.
        if (link.protocol === "com.repup.app:" && link.host === "auth" && link.pathname === "/callback") {
          void Browser.close().catch(() => undefined);
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load on purpose
          window.location.assign(`/auth/callback${link.search}`);
        } else if (link.host === window.location.host) {
          const path = ownPath(link.pathname + link.search);
          if (path) router.push(path);
        }
      }));
      keep(await LocalNotifications.addListener("localNotificationActionPerformed", ({ notification }) => {
        const path = ownPath((notification.extra as { url?: unknown } | undefined)?.url);
        if (path) router.push(path);
      }));
      if (platform() === "android") keep(await App.addListener("backButton", ({ canGoBack }) => {
        const sheet = document.querySelector<HTMLElement>(".gl-sheet[data-shown] .gl-sheet__head button");
        if (sheet) sheet.click();
        else if (canGoBack && window.location.pathname !== "/today") router.back();
        else void App.minimizeApp();
      }));
    })().catch((e) => console.warn("[native]", e));
    return () => { gone = true; stops.forEach((s) => s()); };
  }, [router]);
  return null;
}
