import { useSyncExternalStore } from "react";

/** Which screen is open lives in the address, so the back gesture just works. */
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => void listeners.delete(f); };
export const currentPath = () => window.location.pathname + window.location.search;
export const usePath = () => useSyncExternalStore(subscribe, currentPath);

export function navigate(to: string, { replace = false } = {}) {
  if (to === "/") to = "/onboarding"; // the front page is the website's; the app starts at the first question
  if (to === currentPath()) return;
  window.history[replace ? "replaceState" : "pushState"](null, "", to);
  window.scrollTo({ top: 0 });
  listeners.forEach((f) => f());
}
window.addEventListener("popstate", () => listeners.forEach((f) => f()));
