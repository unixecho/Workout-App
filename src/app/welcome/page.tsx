import { redirect } from "next/navigation";
import { WelcomeScreen } from "@/components/guest/WelcomeScreen";
import { getSession } from "@/lib/server/guard";

/** Where a guest lands after creating an account: pick a name friends can find. */
export default async function WelcomePage() {
  const { supabase, user } = await getSession();
  if (!user) redirect("/onboarding");
  const { data: profile } = await supabase.from("profiles").select("handle, display_name").eq("user_id", user.id).maybeSingle();
  if (!profile?.handle) redirect("/onboarding");
  if (!profile.handle.startsWith("guest_")) redirect("/today");
  return <WelcomeScreen name={profile.display_name ?? ""} email={user.email ?? ""} />;
}
