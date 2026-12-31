import { PlanScreen } from "@/components/plan/PlanScreen";
import { loadPlan } from "@/lib/server/screens/plan";

export default async function PlanPage() {
  return <PlanScreen {...await loadPlan()} />;
}
