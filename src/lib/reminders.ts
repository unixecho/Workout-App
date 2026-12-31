"use client";

import type { Nudge } from "@/lib/coach/nudges";
import { isNativeApp } from "@/lib/native";

/**
 * Reminders come from one of two places, never both:
 *  – installed app: the phone's own notifications, scheduled from Today. They
 *    fire offline. A fixed daily fallback covers days the app isn't opened.
 *  – website: web push, sent by /api/cron/nudges.
 */
export type ReminderState = "on" | "off" | "blocked" | "unsupported" | "install";

const idOf = (key: string) => { let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) % 1_000_000 + 1; };

export async function scheduleToday(nudges: Nudge[], hour: number): Promise<void> {
  if (!isNativeApp()) return;
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    if ((await LocalNotifications.checkPermissions()).display !== "granted") return;
    const { notifications } = await LocalNotifications.getPending();
    if (notifications.length) await LocalNotifications.cancel({ notifications: notifications.map(({ id }) => ({ id })) });
    const at = (h: number, days = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d; };
    const today = nudges.filter((n) => n.hour > hour).map((n) => ({ id: idOf(n.key), title: n.title, body: n.body, schedule: { at: at(n.hour), allowWhileIdle: true }, extra: { url: n.url } }));
    // Opening the app replaces these, so they only reach someone who stayed away.
    const time = nudges.find((n) => n.kind === "training");
    const away = time ? [1, 2, 4, 7].map((days) => ({ id: 2_000_000 + days, title: time.title, body: time.body, schedule: { at: at(time.hour, days), allowWhileIdle: true }, extra: { url: "/today" } })) : [];
    if (today.length + away.length) await LocalNotifications.schedule({ notifications: [...today, ...away] });
  } catch (error) { console.warn("[reminders]", error); }
}

function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(key.length / 4) * 4, "="));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export async function reminderState(): Promise<ReminderState> {
  if (isNativeApp()) {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const { display } = await LocalNotifications.checkPermissions();
    return display === "granted" ? "on" : display === "denied" ? "blocked" : "off";
  }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return ios ? "install" : "unsupported";
  if (!PUBLIC_KEY) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const reg = await navigator.serviceWorker.getRegistration();
  return Notification.permission === "granted" && (await reg?.pushManager.getSubscription()) ? "on" : "off";
}

export async function turnOnReminders(): Promise<ReminderState> {
  if (isNativeApp()) {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    return (await LocalNotifications.requestPermissions()).display === "granted" ? "on" : "blocked";
  }
  if ((await Notification.requestPermission()) !== "granted") return "blocked";
  await navigator.serviceWorker.register("/sw.js");
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY) }));
  const res = await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub) });
  if (!res.ok) throw new Error("subscribe");
  return "on";
}

export async function turnOffReminders(): Promise<ReminderState> {
  if (isNativeApp()) {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const { notifications } = await LocalNotifications.getPending();
    if (notifications.length) await LocalNotifications.cancel({ notifications: notifications.map(({ id }) => ({ id })) });
    return "on"; // the permission itself can only be taken back in the phone's settings
  }
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (sub) {
    await fetch("/api/push/subscribe", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
    await sub.unsubscribe();
  }
  return "off";
}
