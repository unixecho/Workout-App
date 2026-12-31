import { SessionEditorScreen } from "@/components/sessions/SessionEditorScreen";
import { loadSession } from "@/lib/server/screens/session";

export default async function SessionEditorPage({ params }: { params: Promise<{ dayId: string }> }) {
  return <SessionEditorScreen {...await loadSession((await params).dayId)} />;
}
