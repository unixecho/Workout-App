import { FuelScreen } from "@/components/fuel/FuelScreen";
import { loadFuel } from "@/lib/server/screens/fuel";

export default async function FuelPage() {
  return <FuelScreen {...await loadFuel()} />;
}
