import type { Metadata } from "next";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { loadOnboarding } from "@/lib/server/screens/start";

export const metadata: Metadata = { robots: { index: false } };

export default async function OnboardingPage() {
  return <OnboardingFlow {...await loadOnboarding()} />;
}
