"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { TabBar as GlassTabBar } from "glisse";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/lib/i18n/client";
import { isRtl } from "@/lib/i18n";
import { tapFeedback } from "@/lib/native";
import { Icon, type IconName } from "@/components/glass/Icon";
import { settleGlass } from "@/components/glass/motion";

const TABS: { href: string; label: "today" | "plan" | "fuel" | "stats" | "friends"; icon: IconName }[] = [
  { href: "/today", label: "today", icon: "bolt" },
  { href: "/plan", label: "plan", icon: "plan" },
  { href: "/fuel", label: "fuel", icon: "drop" },
  { href: "/stats", label: "stats", icon: "stats" },
  { href: "/friends", label: "friends", icon: "friends" },
];

/** The glass dock. It lives in the layout, so a tab switch never redraws it. */
export function TabBar({ friendRequests = 0, userId = null }: { friendRequests?: number; userId?: string | null }) {
  const pathname = usePathname();
  const { locale, t } = useI18n();
  const [live, setLive] = useState(0); // arrived since the server counted
  const [seenCount, setSeenCount] = useState(friendRequests);
  const [tapped, setTapped] = useState<{ to: string; from: string } | null>(null);
  if (seenCount !== friendRequests) {
    setSeenCount(friendRequests);
    setLive(0);
  }
  const requests = friendRequests + live;

  // The realtime socket must carry the person's token, or RLS shows it
  // nothing; onAuthStateChange keeps it right however hydration is timed.
  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      supabase.realtime.setAuth(session?.access_token ?? null);
      channel ??= supabase
        .channel("tabbar-requests")
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "friend_requests", filter: `addressee_id=eq.${userId}` }, () => setLive((n) => n + 1))
        .subscribe();
    });
    return () => {
      subscription.unsubscribe();
      if (channel) supabase.removeChannel(channel);
    };
  }, [userId]);

  const current = TABS.find((tab) => pathname === tab.href || pathname.startsWith(`${tab.href}/`))?.href ?? null;
  // The tapped tab lights at once instead of waiting for its page.
  const selected = tapped && tapped.from === pathname ? tapped.to : current;
  const items = TABS.map((tab) => ({
    value: tab.href,
    href: tab.href,
    label: t.tabs[tab.label],
    icon: (
      <span className="gl-dock__icon">
        <Icon name={tab.icon} size={23} />
        {tab.href === "/friends" && requests > 0 && (
          <span className="gl-count"><span aria-hidden="true">{requests > 99 ? "99+" : requests}</span><span className="sr-only">{t.friendsScreen.pendingRequests(requests)}</span></span>
        )}
      </span>
    ),
  }));
  return (
    <nav className="gl-dock" aria-label={t.tabs.navLabel}>
      <div dir="ltr">
        <GlassTabBar
          aria-label={t.tabs.navLabel}
          link={Link}
          items={isRtl(locale) ? items.reverse() : items}
          value={selected}
          onValueChange={(to) => {
            settleGlass();
            tapFeedback();
            if (to === current) window.scrollTo({ top: 0, behavior: "smooth" });
            else setTapped({ to, from: pathname });
          }}
        />
      </div>
    </nav>
  );
}
