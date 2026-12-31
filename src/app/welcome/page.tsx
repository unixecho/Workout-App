import { WelcomeScreen } from "@/components/guest/WelcomeScreen";
import { loadWelcome } from "@/lib/server/screens/start";

export default async function WelcomePage() {
  return <WelcomeScreen {...await loadWelcome()} />;
}
