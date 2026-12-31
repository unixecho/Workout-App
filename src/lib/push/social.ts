import "server-only";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Locale } from "@/lib/i18n";
import { pushTo } from "./send";

type SocialEvent = "request" | "accepted" | "poke";
const COPY: Record<Locale, Record<SocialEvent, (name: string) => { title: string; body: string }>> = {
  en: {
    request: (n) => ({ title: "New training partner?", body: `${n} wants to be friends.` }),
    accepted: (n) => ({ title: "You're friends now 🤝", body: `${n} accepted your request.` }),
    poke: (n) => ({ title: `👊 ${n}`, body: "sent you a fist-bump. Send one back?" }),
  },
  he: {
    request: (n) => ({ title: "בקשת חברות חדשה", body: `${n} רוצה להתחבר אליך.` }),
    accepted: (n) => ({ title: "אתם חברים 🤝", body: `הבקשה שלך אל ${n} אושרה.` }),
    poke: (n) => ({ title: `👊 ${n}`, body: "נשלח אליך אגרוף. להחזיר?" }),
  },
};

/** Runs after the response is sent, so a slow push service never slows a tap. */
export async function notifyUser(userId: string, event: SocialEvent, fromName: string) {
  after(async () => {
    const { data: prefs } = await createAdminClient().from("notification_prefs").select("friend_activity_enabled").eq("user_id", userId).maybeSingle();
    if (prefs?.friend_activity_enabled === false) return;
    await pushTo(userId, (locale) => ({ ...COPY[locale][event](fromName), url: "/friends", tag: `social-${event}` }));
  });
}
