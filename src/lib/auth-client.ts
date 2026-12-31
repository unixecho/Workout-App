"use client";

import { createClient } from "@/lib/supabase/client";
import { forgetDevice } from "@/lib/device";
import { isNativeApp } from "@/lib/native";

export type Provider = "google" | "apple";
/** Apple's button appears once the owner has set it up in Supabase (docs/LAUNCH.md). */
export const APPLE_ON = process.env.NEXT_PUBLIC_APPLE_SIGN_IN === "1";

/** Where people are sent back to: the site, or the installed app's own link. */
const NATIVE_CALLBACK = "com.repup.app://auth/callback";
const callback = (next: string) => (isNativeApp() ? `${NATIVE_CALLBACK}?next=${encodeURIComponent(next)}` : `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`);

/** Google refuses to sign in inside an app's web view, so the app opens the system browser. */
async function open(url: string) {
  if (isNativeApp()) {
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url });
  } else window.location.assign(url);
}

export async function signInWith(provider: Provider, next = "/today"): Promise<boolean> {
  const { data, error } = await createClient().auth.signInWithOAuth({ provider, options: { redirectTo: callback(next), skipBrowserRedirect: true } });
  if (error || !data.url) return false;
  await open(data.url);
  return true;
}

/** Turns a guest into a member: same user, same history, now with a way back in. */
export async function linkWith(provider: Provider): Promise<boolean> {
  const { data, error } = await createClient().auth.linkIdentity({ provider, options: { redirectTo: callback("/welcome"), skipBrowserRedirect: true } });
  if (error || !data?.url) return false;
  await open(data.url);
  return true;
}

/** A real, private account without an e-mail address. Its data is protected like anyone's. */
export async function continueAsGuest(): Promise<boolean> {
  const { error } = await createClient().auth.signInAnonymously();
  return !error;
}

export async function signOut() {
  await createClient().auth.signOut({ scope: "local" });
  await forgetDevice();
  // A full load: nothing of the previous person stays in memory.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load on purpose
  window.location.assign("/");
}
