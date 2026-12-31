import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Locale } from "@/lib/i18n";

/**
 * A request from the installed app. It carries its own token, language and
 * time zone and never a cookie, so no other website can send one in a
 * person's name. Only /api/app starts this; everywhere else it is null.
 */
export interface AppRequest {
  token: string | null;
  locale: Locale;
  tz: string | null;
  session?: Promise<{ supabase: SupabaseClient; user: User | null }>; // one check per request
}
const store = new AsyncLocalStorage<AppRequest>();
export const appRequest = () => store.getStore() ?? null;
export const asApp = <T,>(request: AppRequest, work: () => Promise<T>) => store.run(request, work);
