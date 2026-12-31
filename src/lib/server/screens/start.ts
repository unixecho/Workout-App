import "server-only";
import { redirect } from "next/navigation";
import type { ComponentProps } from "react";
import type { WelcomeScreen } from "@/components/guest/WelcomeScreen";
import type { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { getSession } from "@/lib/server/guard";

export async function loadOnboarding(): Promise<ComponentProps<typeof OnboardingFlow>> {
  const { supabase, user } = await getSession();
  if (!user) return { account: "none", name: "" };
  const { data: profile } = await supabase.from("profiles").select("handle, display_name").eq("user_id", user.id).maybeSingle();
  // The handle is written last, so its presence means onboarding is finished.
  if (profile?.handle) redirect("/today");
  return { account: user.is_anonymous ? "guest" : "member", name: profile?.display_name ?? "" };
}

/** Where a guest lands after creating an account: pick a name friends can find. */
export async function loadWelcome(): Promise<ComponentProps<typeof WelcomeScreen>> {
  const { supabase, user } = await getSession();
  if (!user) redirect("/onboarding");
  const { data: profile } = await supabase.from("profiles").select("handle, display_name").eq("user_id", user.id).maybeSingle();
  if (!profile?.handle) redirect("/onboarding");
  if (!profile.handle.startsWith("guest_")) redirect("/today");
  return { name: profile.display_name ?? "", email: user.email ?? "" };
}

/** What the tab bar shows: open friend requests. */
export async function loadTabs(): Promise<{ friendRequests: number; userId: string | null }> {
  const { supabase, user } = await getSession();
  if (!user) return { friendRequests: 0, userId: null };
  const { count } = await supabase.from("friend_requests").select("id", { count: "exact", head: true }).eq("addressee_id", user.id).eq("status", "pending");
  return { friendRequests: count ?? 0, userId: user.id };
}
