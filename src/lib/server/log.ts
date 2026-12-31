import "server-only";
import { after } from "next/server";
import { scrub } from "@/lib/scrub";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Every server error ends up here: in the host's log, and without personal
 * data in error_log (migration 0022), which only the server can read. Never
 * throws and never keeps the person waiting.
 */
export function logError(area: string, error: unknown): void {
  const e = (error ?? {}) as { message?: unknown; code?: unknown };
  const text = scrub([e.code, typeof error === "string" ? error : e.message].filter((v) => typeof v === "string" && v).join(" ")) || "no message";
  console.error(`[${area}] ${text}`);
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) return;
  const save = async () => {
    try {
      await createAdminClient().rpc("log_error", { p_area: area.slice(0, 60), p_message: text, p_release: (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7) }).abortSignal(AbortSignal.timeout(3000));
    } catch { /* the database is what is down: the host's log has it */ }
  };
  try { after(save); } catch { void save(); }
}
