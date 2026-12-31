import { Preferences } from "@capacitor/preferences";
import { createClient as create, type SupabaseClient } from "@supabase/supabase-js";

/**
 * The session lives in the app's own storage, not the web view's, which the
 * phone may empty when it runs low on space. A guest's account exists only here.
 */
const storage = {
  getItem: async (key: string) => (await Preferences.get({ key })).value,
  setItem: (key: string, value: string) => Preferences.set({ key, value }),
  removeItem: (key: string) => Preferences.remove({ key }),
};
let client: SupabaseClient | null = null;
export const createClient = () => (client ??= create(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
  auth: { storage, storageKey: "repup-session", flowType: "pkce", detectSessionInUrl: false, autoRefreshToken: true, persistSession: true },
}));
