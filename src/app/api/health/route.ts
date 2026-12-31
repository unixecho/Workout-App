import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Is everything a person needs up? Yes or no per part, nothing else: anyone
 * may call this. The hourly check (tests/live/smoke.mjs) reads it.
 */
type Health = { ok: boolean; checks: Record<"settings" | "library" | "server" | "guests", boolean>; google: boolean; reminders: boolean; release: string };
let last: { at: number; answer: Promise<Health> } | null = null;

const yes = async (work: () => PromiseLike<boolean>) => { try { return await work(); } catch { return false; } };

async function look(): Promise<Health> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const settings = Boolean(url && key && process.env.SUPABASE_SERVICE_ROLE_KEY);
  const signal = AbortSignal.timeout(6000);
  let google = false;
  const [library, server, guests] = settings ? await Promise.all([
    // As a visitor: the address, the public key and the seeded exercises.
    yes(async () => ((await createClient(url!, key!, { auth: { persistSession: false } }).from("exercises").select("id", { count: "exact", head: true }).abortSignal(signal)).count ?? 0) >= 100),
    // As the server: the secret key and the newest migration.
    yes(async () => !(await createAdminClient().from("error_log").select("day").limit(1).abortSignal(signal)).error),
    // New people start as guests; without this nobody can.
    yes(async () => {
      const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key! }, signal, cache: "no-store" });
      const external = ((await r.json()) as { external?: Record<string, boolean> }).external;
      google = external?.google === true;
      return r.ok && external?.anonymous_users === true;
    }),
  ]) : [false, false, false];
  const checks = { settings, library, server, guests };
  return {
    ok: Object.values(checks).every(Boolean), checks, google,
    reminders: Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT),
    release: (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7),
  };
}

export async function GET() {
  // Many callers cost one look per ten seconds.
  if (!last || Date.now() - last.at > 10_000) last = { at: Date.now(), answer: look() };
  const health = await last.answer;
  return NextResponse.json(health, { status: health.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
