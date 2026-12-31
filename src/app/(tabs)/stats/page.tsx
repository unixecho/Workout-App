import { StatsScreen } from "@/components/stats/StatsScreen";
import { loadStats } from "@/lib/server/screens/stats";

export default async function StatsPage() {
  return <StatsScreen {...await loadStats()} />;
}
