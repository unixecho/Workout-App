import { asLocale, DEFAULT_LOCALE } from "@/lib/i18n";
import { chooseLocale } from "./locale";
import { refresh, saveForLater } from "./store";

/** The website keeps the language in a cookie; the app keeps it on the phone. */
export async function setLocale(value: string) {
  chooseLocale(asLocale(value) ?? DEFAULT_LOCALE);
  await refresh();
  saveForLater();
}
