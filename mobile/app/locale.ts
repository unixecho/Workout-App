import { useSyncExternalStore } from "react";
import { asLocale, isRtl, negotiateLocale, type Locale } from "@/lib/i18n";

const KEY = "repup:locale";
const listeners = new Set<() => void>();
let locale: Locale = asLocale(localStorage.getItem(KEY)) ?? negotiateLocale(navigator.languages.join(","));

function apply() {
  document.documentElement.lang = locale;
  document.documentElement.dir = isRtl(locale) ? "rtl" : "ltr";
}
apply();
export const currentLocale = () => locale;
export const useLocale = () => useSyncExternalStore((f) => { listeners.add(f); return () => void listeners.delete(f); }, currentLocale);
export function chooseLocale(next: Locale) {
  locale = next;
  localStorage.setItem(KEY, next);
  apply();
  listeners.forEach((f) => f());
}
