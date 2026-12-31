/**
 * What only the installed app can do, loaded when needed so the website never
 * downloads it. Every function is safe to call in a plain browser.
 */
interface CapacitorGlobal { isNativePlatform?: () => boolean; getPlatform?: () => string }
const cap = () => (typeof window === "undefined" ? undefined : (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor);

export const isNativeApp = () => cap()?.isNativePlatform?.() === true;
export const platform = (): "ios" | "android" | "web" => (isNativeApp() ? ((cap()?.getPlatform?.() as "ios" | "android") ?? "web") : "web");

/** A light tick under the finger. */
export function tapFeedback(kind: "light" | "success" = "light") {
  if (isNativeApp()) {
    import("@capacitor/haptics").then(({ Haptics, ImpactStyle, NotificationType }) =>
      kind === "success" ? Haptics.notification({ type: NotificationType.Success }) : Haptics.impact({ style: ImpactStyle.Light }),
    ).catch(() => undefined);
    return;
  }
  try {
    navigator.vibrate?.(kind === "success" ? [12, 60, 18] : 6);
  } catch {
    /* best effort */
  }
}
