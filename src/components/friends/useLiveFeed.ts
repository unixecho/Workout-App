"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { feedItemFrom, type ActivityEventRow, type FeedItem } from "@/lib/feed";
import type { Locale } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

/**
 * The feed as it happens (docs/TD.md § Realtime usage). The socket must carry
 * the person's own token, or row level security filters out every row. Phones
 * drop sockets in the background, so coming back also refreshes.
 */
export function useLiveFeed(feed: FeedItem[], userId: string, locale: Locale) {
  const router = useRouter();
  const [items, setItems] = useState(feed);
  const [seed, setSeed] = useState(feed);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const known = useRef(new Set<string>());
  // A refresh from the server replaces the list (state alone keeps its first value).
  if (seed !== feed) { setSeed(feed); setItems(feed); }
  useEffect(() => { known.current = new Set(items.map((i) => i.eventId)); }, [items]);

  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    const count = (eventId: string, by: number) => setItems((list) => list.map((i) => (i.eventId === eventId ? { ...i, bumpCount: Math.max(0, i.bumpCount + by) } : i)));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      void supabase.realtime.setAuth(session?.access_token ?? null);
      if (channel || !session) return;
      channel = supabase.channel("friends-live")
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "feed_entries", filter: `recipient_id=eq.${userId}` }, async ({ new: row }) => {
          const eventId = row.event_id as string;
          if (known.current.has(eventId)) return;
          const { data } = await supabase.from("activity_events").select("id, user_id, type, payload").eq("id", eventId).maybeSingle();
          if (!data) return;
          const item = feedItemFrom(eventId, (row.created_at as string) ?? new Date().toISOString(), data as ActivityEventRow, userId, locale);
          setItems((list) => (list.some((i) => i.eventId === eventId) ? list : [item, ...list]));
          setFresh((set) => new Set(set).add(eventId));
        })
        // Your own tap is already on screen.
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "fist_bumps" }, ({ new: row }) => { if (row.from_user_id !== userId) count(row.event_id as string, 1); })
        .on("postgres_changes", { event: "DELETE", schema: "public", table: "fist_bumps" }, ({ old: row }) => { if (row.from_user_id !== userId) count(row.event_id as string, -1); })
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "friend_requests", filter: `addressee_id=eq.${userId}` }, () => router.refresh())
        .subscribe();
    });
    let last = Date.now();
    const back = () => { if (document.visibilityState === "visible" && Date.now() - last > 5000) { last = Date.now(); router.refresh(); } };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      subscription.unsubscribe();
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [userId, router, locale]);
  return { items, setItems, fresh };
}
