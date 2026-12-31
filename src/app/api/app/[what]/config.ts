/**
 * The public settings of this site, the ones every page of it already carries.
 * The installed app asks for them once, so they can change without a new build.
 */
export const publicConfig = () => ({
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  apple: process.env.NEXT_PUBLIC_APPLE_SIGN_IN === "1" ? "1" : "",
});
