import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/**
 * Builds the screens that ship inside the iPhone and Android apps, from the
 * same components as the website. Output: mobile/www, copied into both
 * projects by `npx cap sync`. APP_API_URL points a test build at another site.
 */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const API = (process.env.APP_API_URL || "https://workout-app-jade-theta.vercel.app").replace(/\/$/, "");

/** A server action becomes a call to /api/app/action. None of its code ships. */
const serverActions = (): Plugin => ({
  name: "server-actions",
  enforce: "pre",
  load(id) {
    const file = id.split("?")[0];
    if (!file.endsWith("actions.ts")) return null;
    const code = readFileSync(file, "utf8");
    if (!/^\s*["']use server["']/.test(code)) return null;
    const names = [...code.matchAll(/^export async function (\w+)/gm)].map((m) => m[1]);
    return `import { call } from ${JSON.stringify(here("./app/actions.ts"))};\n${names.map((n) => `export const ${n} = (...args) => call("${n}", args);`).join("\n")}`;
  },
});

/** The page may load its own files and talk to our server and Supabase, nothing else. */
const live = (url: string) => `${url} ${url.replace(/^http/, "ws")}`;
const supabase = process.env.APP_SUPABASE_URL ? live(process.env.APP_SUPABASE_URL) : live("https://*.supabase.co");
const policy = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https://*.googleusercontent.com", "font-src 'self' data:",
  `connect-src 'self' ${API} ${supabase}`, "worker-src 'self' blob:", "media-src 'self' blob:", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-src 'none'",
].join("; ");

export default defineConfig({
  root: here("./app"),
  plugins: [serverActions(), react(), { name: "policy", transformIndexHtml: (html) => html.replace("%POLICY%", policy) }],
  resolve: {
    alias: [
      { find: "next/link", replacement: here("./app/shims/link.tsx") },
      { find: "next/navigation", replacement: here("./app/shims/navigation.ts") },
      { find: "@/lib/supabase/client", replacement: here("./app/session.ts") },
      { find: "@/lib/i18n/actions", replacement: here("./app/language.ts") },
      { find: "@/lib/device", replacement: here("./app/shims/device.ts") },
      { find: /^@\//, replacement: here("../src/") },
    ],
  },
  define: {
    "process.env.APP_API_URL": JSON.stringify(API),
    "process.env.NEXT_PUBLIC_SITE_URL": JSON.stringify(API),
    "process.env.NEXT_PUBLIC_SUPABASE_URL": "globalThis.REPUP.supabaseUrl",
    "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY": "globalThis.REPUP.supabaseKey",
    "process.env.NEXT_PUBLIC_APPLE_SIGN_IN": "globalThis.REPUP.apple",
    "process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY": '""',
    "process.env.NEXT_PUBLIC_APP_STORE_URL": '""',
    "process.env.NEXT_PUBLIC_PLAY_STORE_URL": '""',
    "process.env.VERCEL_PROJECT_PRODUCTION_URL": '""',
  },
  build: { outDir: process.env.APP_OUT || here("./www"), emptyOutDir: true, target: ["es2022", "safari16", "chrome105"], chunkSizeWarningLimit: 1200 },
});
