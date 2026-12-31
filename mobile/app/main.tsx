import { Preferences } from "@capacitor/preferences";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { readReturn } from "@/lib/auth-return";
import { getDictionary } from "@/lib/i18n";
import { currentLocale } from "./locale";
import { openQueue } from "./queue";
import { ask, tryAgain } from "./server";
import { createClient } from "./session";
import { forgetScreens } from "./store";
import "glisse/styles.css";
import "@/app/globals.css";
import "@/components/glass/glass.css";
import "@/components/screens.css";
import "./app.css";

/** The site's public settings. Asked for once, kept, and renewed quietly. */
interface Config { supabaseUrl: string; supabaseKey: string; apple: string }
declare global { var REPUP: Config }
const KEY = "repup-config";
async function configure() {
  const renew = async () => {
    const config = await ask<Config>("config", undefined, { signedIn: false });
    if (!config.supabaseUrl) throw new Error("no config");
    await Preferences.set({ key: KEY, value: JSON.stringify(config) });
    return config;
  };
  const kept = (await Preferences.get({ key: KEY })).value;
  if (kept) { globalThis.REPUP = JSON.parse(kept) as Config; void renew().catch(() => undefined); }
  else globalThis.REPUP = await renew();
}

/** Which screen to open: back from signing in, a reload, or a fresh start. */
async function start(): Promise<string | null> {
  const { pathname, search } = window.location;
  if (pathname === "/auth/callback") {
    const { next, code, problem } = readReturn(new URLSearchParams(search));
    if (problem || !code) return problem ?? next;
    const { auth } = createClient();
    const before = (await auth.getSession()).data.session?.user.id;
    const { data, error } = await auth.exchangeCodeForSession(code);
    if (!error && before && data.user.id !== before) await forgetScreens();
    return error ? "/onboarding?auth=failed" : next;
  }
  if (pathname !== "/" && pathname !== "/index.html") return null;
  const { data, error } = await createClient().auth.getSession();
  return data.session || error?.name === "AuthRetryableFetchError" ? "/today" : "/onboarding";
}

const root = createRoot(document.getElementById("app")!);
async function boot() {
  try {
    await configure();
    await openQueue();
    const to = await start();
    if (to) window.history.replaceState(null, "", to);
    const { default: App } = await import("./App");
    root.render(<StrictMode><App /></StrictMode>);
  } catch (error) {
    console.warn("[start]", error);
    const t = getDictionary(currentLocale());
    root.render(
      <main className="ob" style={{ justifyContent: "center", textAlign: "center" }}>
        <span aria-hidden style={{ fontSize: 54 }}>📡</span>
        <h1 className="ob__title">{t.offline.title}</h1>
        <p className="ob__sub">{t.offline.first}</p>
        <button type="button" className="gl-btn gl-btn--main" onClick={() => { tryAgain(); void boot(); }}>{t.offline.retry}</button>
      </main>,
    );
  }
}
void boot();
