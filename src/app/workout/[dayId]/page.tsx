import { WorkoutPlayer } from "@/components/workout/WorkoutPlayer";
import { loadWorkout } from "@/lib/server/screens/workout";

export default async function WorkoutPage({ params }: { params: Promise<{ dayId: string }> }) {
  return <WorkoutPlayer {...await loadWorkout((await params).dayId)} />;
}
