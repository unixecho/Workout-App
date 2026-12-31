import { AuthNotice } from "@/components/auth/AuthNotice";
import { TabBar } from "@/components/TabBar";
import { getSession } from "@/lib/server/guard";

export default async function TabsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { supabase, user } = await getSession();
  const { count } = user ? await supabase.from("friend_requests").select("id", { count: "exact", head: true }).eq("addressee_id", user.id).eq("status", "pending") : { count: 0 };
  return (
    <>
      {children}
      <TabBar friendRequests={count ?? 0} userId={user?.id ?? null} />
      <AuthNotice />
    </>
  );
}
