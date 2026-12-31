import "server-only";
import * as webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Locale } from "@/lib/i18n";
import { isAllowedPushEndpoint } from "./endpoint";

export interface PushMessage { title: string; body: string; url: string; tag: string }
interface Subscription { endpoint: string; p256dh: string; auth: string; locale: Locale }

let ready: boolean | null = null;
function configured(): boolean {
  if (ready !== null) return ready;
  const { NEXT_PUBLIC_VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: key, VAPID_SUBJECT: subject } = process.env;
  if (!pub || !key || !subject) return (ready = false);
  try {
    webpush.setVapidDetails(subject, pub, key);
    ready = true;
  } catch (e) {
    console.error("[push] bad VAPID configuration", e instanceof Error ? e.message : "");
    ready = false;
  }
  return ready;
}

/**
 * Sends to every device of one person. Never throws: a push that fails must
 * not fail the thing it reports on. A device that is gone is forgotten.
 */
export async function pushTo(userId: string, message: (locale: Locale) => PushMessage): Promise<number> {
  if (!configured()) return 0;
  const admin = createAdminClient();
  const { data } = await admin.from("push_subscriptions").select("endpoint, p256dh, auth, locale").eq("user_id", userId).limit(10);
  const results = await Promise.all(((data ?? []) as Subscription[]).map(async (s) => {
    if (!isAllowedPushEndpoint(s.endpoint)) return false;
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ ...message(s.locale), lang: s.locale }), { TTL: 3600, timeout: 8000 });
      return true;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await admin.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
      else console.error("[push] send failed", status ?? "network");
      return false;
    }
  }));
  return results.filter(Boolean).length;
}
