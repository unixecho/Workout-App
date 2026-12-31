/**
 * The few things a website and the installed app do differently. The app is
 * built with its own version of this file (mobile/app/shims/device.ts).
 */
export const siteHost = () => window.location.host;

/** Hands the person a file with everything we hold about them. */
export async function saveMyData(): Promise<void> {
  Object.assign(document.createElement("a"), { href: "/api/me/export", download: "repup-data.json" }).click();
}

/** Signing out: nothing of this person stays on the device. */
export async function forgetDevice(): Promise<void> {}
