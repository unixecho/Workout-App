import { TodayScreen } from "@/components/today/TodayScreen";
import { loadToday } from "@/lib/server/screens/today";

export default async function TodayPage() {
  return <TodayScreen {...await loadToday()} />;
}
