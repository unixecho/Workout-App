import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { getSession } from "@/lib/server/guard";

export const metadata: Metadata = { robots: { index: false } };

export default async function OnboardingPage() {
  const { supabase, user } = await getSession();
  if (!user) return <OnboardingFlow account="none" name="" />;
  const { data: profile } = await supabase.from("profiles").select("handle, display_name").eq("user_id", user.id).maybeSingle();
  // The handle is written last, so its presence means onboarding is finished.
  if (profile?.handle) redirect("/today");
  return <OnboardingFlow account={user.is_anonymous ? "guest" : "member"} name={profile?.display_name ?? ""} />;
}
