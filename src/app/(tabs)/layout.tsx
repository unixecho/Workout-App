import { AuthNotice } from "@/components/auth/AuthNotice";
import { TabBar } from "@/components/TabBar";
import { loadTabs } from "@/lib/server/screens/start";

export default async function TabsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      {children}
      <TabBar {...await loadTabs()} />
      <AuthNotice />
    </>
  );
}
