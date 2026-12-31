import { ProfileScreen } from "@/components/profile/ProfileScreen";
import { loadProfile } from "@/lib/server/screens/profile";

export default async function ProfilePage() {
  return <ProfileScreen {...await loadProfile()} />;
}
