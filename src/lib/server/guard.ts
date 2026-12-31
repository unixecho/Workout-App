import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import type { ZodType } from "zod";
import { appRequest } from "@/lib/server/app-request";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { localNow, safeTimeZone, TZ_COOKIE } from "@/lib/time";

/**
 * What every server action starts with. Errors carry a short code only: the
 * database's own message describes our tables, so it goes to the server log.
 */
export class ActionError extends Error {
  constructor(public code: "signed_out" | "invalid" | "forbidden" | "slow_down" | "failed" | "guest") {
    super(code);
  }
}

/** One auth check per request, shared by layout, page and actions. */
export const getSession = cache(async () => {
  const app = appRequest();
  if (app) return (app.session ??= createClient().then(async (supabase) => ({ supabase, user: app.token ? (await supabase.auth.getUser(app.token)).data.user : null })));
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
});

export async function requireUser() {
  const { supabase, user } = await getSession();
  if (!user) throw new ActionError("signed_out");
  return { supabase, user, isGuest: user.is_anonymous === true };
}

/** A real account: guests have no social features (nobody to be accountable to). */
export async function requireMember() {
  const session = await requireUser();
  if (session.isGuest) throw new ActionError("guest");
  return session;
}

export function parse<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new ActionError("invalid");
  return result.data;
}

/** Database errors: logged here, never shown. */
export function check(error: { message: string; code?: string } | null, where: string): void {
  if (!error) return;
  console.error(`[${where}] ${error.code ?? ""} ${error.message}`);
  throw new ActionError("failed");
}

/** Shared counter in Postgres (migration 0018). If the counter itself is down the action still works. */
export async function rateLimit(key: string, max: number, windowSeconds: number) {
  const { data, error } = await createAdminClient().rpc("check_rate_limit", { p_key: key, p_max: max, p_window_seconds: windowSeconds });
  if (error) {
    console.error(`[rate-limit] ${error.message}`);
    return;
  }
  if (data === false) throw new ActionError("slow_down");
}

export async function getTimeZone() {
  const app = appRequest();
  if (app) return safeTimeZone(app.tz);
  return safeTimeZone((await cookies()).get(TZ_COOKIE)?.value);
}

/** The viewer's time zone and their local "now". */
export async function getLocalNow() {
  const tz = await getTimeZone();
  return { tz, ...localNow(tz) };
}
