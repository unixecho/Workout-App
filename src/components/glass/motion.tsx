"use client";

import { useEffect } from "react";
import { TZ_COOKIE } from "@/lib/time";

/**
 * Glass bends what is behind it with a filter that re-runs over moving
 * content. While the page scrolls, and briefly after a tab switch, glass.css
 * swaps it for a plain blur (measured in our other apps).
 */
let switchTimer = 0;
export function settleGlass(ms = 900) {
  const root = document.documentElement;
  root.classList.add("is-switching");
  window.clearTimeout(switchTimer);
  switchTimer = window.setTimeout(() => root.classList.remove("is-switching"), ms);
}

/** Mounted once for the whole app: scroll state, and the device's time zone for the server. */
export function AppEffects() {
  useEffect(() => {
    const root = document.documentElement;
    let timer = 0;
    const onScroll = () => {
      root.classList.add("is-scrolling");
      window.clearTimeout(timer);
      timer = window.setTimeout(() => root.classList.remove("is-scrolling"), 180);
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && !document.cookie.includes(`${TZ_COOKIE}=${encodeURIComponent(tz)}`)) {
      const secure = location.protocol === "https:" ? "; secure" : "";
      document.cookie = `${TZ_COOKIE}=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax${secure}`;
    }
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
    };
  }, []);
  return null;
}
