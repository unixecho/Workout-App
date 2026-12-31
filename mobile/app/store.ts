import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { useSyncExternalStore } from "react";
import { currentLocale } from "./locale";
import { clearQueue, flush, pending } from "./queue";
import { currentPath, navigate } from "./router";
import { ask, Offline, Refused, tryAgain, type Answer } from "./server";

/**
 * What was last on every screen, kept on the phone: a screen opens at once
 * with it and is then brought up to date. Without reception it simply stays.
 */
export type Props = Record<string, unknown>;
export interface Entry { props: Props; tabs?: Props }
export type State = "ready" | "offline" | "failed" | "missing";

const PREFIX = "repup:screen:";
const memory = new Map<string, Entry>();
const states = new Map<string, State>();
const listeners = new Set<() => void>();
let version = 0;
export const changed = () => { version++; listeners.forEach((f) => f()); };
export const useStore = () => useSyncExternalStore((f) => { listeners.add(f); return () => void listeners.delete(f); }, () => version);

export const localDate = (at = new Date()) => `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
/** Today is kept per date, so tomorrow opens with tomorrow's workout. */
const keyOf = (path: string, date = localDate()) => `${PREFIX}${currentLocale()}:${path === "/today" ? `/today@${date}` : path}`;

function get(key: string): Entry | null {
  const known = memory.get(key);
  if (known) return known;
  try {
    const entry = JSON.parse(localStorage.getItem(key) ?? "null") as Entry | null;
    if (entry) memory.set(key, entry);
    return entry;
  } catch { return null; }
}
function set(key: string, entry: Entry) {
  memory.set(key, entry);
  if (/:\/(onboarding|welcome)/.test(key)) return; // true only for this moment
  try { localStorage.setItem(key, JSON.stringify(entry)); } catch { /* full: it stays in memory */ }
}
export const read = (path: string) => get(keyOf(path));
export const stateOf = (path: string) => states.get(path) ?? null;

/** Changes saved screens on the spot, for things done without reception. `where` gets the path, "/today@date" included. */
export function patch(where: (path: string) => boolean, change: (props: Props) => Props) {
  const start = `${PREFIX}${currentLocale()}:`;
  const keys = new Set([...memory.keys(), ...Object.keys(localStorage)].filter((k) => k.startsWith(start) && where(k.slice(start.length))));
  for (const key of keys) { const entry = get(key); if (entry) set(key, { ...entry, props: change(entry.props) }); }
  changed();
}

const latest = new Map<string, number>();
let loadedAt = 0;
export async function load(path: string): Promise<void> {
  const turn = (latest.get(path) ?? 0) + 1;
  latest.set(path, turn);
  let state: State = "ready";
  try {
    // First what was done offline, or the answer would undo it on screen.
    if (pending() && !(await flush())) throw new Offline();
    const key = keyOf(path);
    const answer = await ask<Answer>(`screen?path=${encodeURIComponent(path)}`);
    if (latest.get(path) !== turn) return;
    if (answer.redirect) { if (currentPath() === path) navigate(answer.redirect, { replace: true }); return; }
    if (answer.missing) state = "missing";
    else set(key, { props: answer.props as Props, tabs: answer.tabs as Props | undefined });
    loadedAt = Date.now();
  } catch (error) {
    if (latest.get(path) !== turn) return;
    state = error instanceof Refused ? "failed" : "offline";
  }
  states.set(path, state);
  changed();
}
export const refresh = () => load(currentPath());

// ── Ahead of time: the coming week, for a gym without reception ──────────
let timer = 0;
export function saveForLater(wait = 4_000) {
  window.clearTimeout(timer);
  timer = window.setTimeout(async () => {
    try {
      if (pending()) return;
      const { todays, screens } = await ask<{ todays: { date: string; props: Props }[]; screens: Record<string, Props> }>("offline", undefined, { ms: 60_000 });
      if (pending()) return;
      const tabs = read("/today")?.tabs;
      const keep = new Set(todays.map((t) => keyOf("/today", t.date)));
      for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX) && ((key.includes(":/today@") && !keep.has(key)) || key.includes(":/workout/"))) { localStorage.removeItem(key); if (!key.endsWith(currentPath())) memory.delete(key); }
      for (const t of todays) set(keyOf("/today", t.date), { props: t.props, tabs });
      for (const [path, props] of Object.entries(screens)) if (path !== currentPath()) set(keyOf(path), { props, tabs: read(path)?.tabs ?? tabs });
      localStorage.setItem("repup:saved", String(Date.now()));
    } catch (error) { console.warn("[offline]", error); }
  }, wait);
}
export const savedRecently = () => Date.now() - Number(localStorage.getItem("repup:saved") ?? 0) < 6 * 3_600_000;

/** Back online, or back in the app: send what is waiting and look again. */
async function wake(force: boolean) {
  if (document.visibilityState !== "visible") return;
  if (force) tryAgain();
  if (pending() && (await flush())) saveForLater();
  if (!currentPath().startsWith("/workout/") && !currentPath().startsWith("/onboarding") && (force || Date.now() - loadedAt > 60_000)) void refresh();
}
window.addEventListener("online", () => void wake(true));
document.addEventListener("visibilitychange", () => void wake(false));
window.setInterval(() => { if (pending()) { tryAgain(); void wake(true); } }, 30_000);

/** Another person signed in on this phone: nothing of the one before is shown or sent. */
export async function forgetScreens() {
  window.clearTimeout(timer);
  memory.clear();
  states.clear();
  await clearQueue();
  for (const key of Object.keys(localStorage)) if (key.startsWith("repup") && key !== "repup:locale") localStorage.removeItem(key);
}

/** After signing out or deleting: only the language stays. */
export async function forget() {
  await forgetScreens();
  await Preferences.remove({ key: "repup-session" });
  if (Capacitor.isNativePlatform()) {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const { notifications } = await LocalNotifications.getPending();
    if (notifications.length) await LocalNotifications.cancel({ notifications: notifications.map(({ id }) => ({ id })) });
  }
}
