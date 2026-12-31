import { FriendsTab } from "@/components/friends/FriendsScreen";
import { loadFriends } from "@/lib/server/screens/friends";

export default async function FriendsPage() {
  return <FriendsTab {...await loadFriends()} />;
}
