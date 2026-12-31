import { BadgesScreen } from "@/components/badges/BadgesScreen";
import { loadBadges } from "@/lib/server/screens/badges";

export default async function BadgesPage() {
  return <BadgesScreen {...await loadBadges()} />;
}
