import "server-only";
import type { ComponentProps } from "react";
import type { FriendCard, FriendsTab } from "@/components/friends/FriendsScreen";
import { requireProfile } from "@/lib/data";
import { feedItemFrom, type ActivityEventRow } from "@/lib/feed";
import { getI18n } from "@/lib/i18n/server";

export async function loadFriends(): Promise<ComponentProps<typeof FriendsTab>> {
  const [{ supabase, user, profile, isGuest }, { locale }] = await Promise.all([requireProfile(), getI18n()]);
  const name = profile.display_name ?? "";
  if (isGuest) return { name, member: null };

  const [{ data: cards }, { data: rows }] = await Promise.all([
    supabase.rpc("friend_cards"),
    supabase.from("feed_entries").select("event_id, created_at, activity_events(id, user_id, type, payload)").eq("recipient_id", user.id).order("created_at", { ascending: false }).limit(30),
  ]);
  const ids = (rows ?? []).map((f) => f.event_id);
  const { data: bumps } = ids.length ? await supabase.from("fist_bumps").select("event_id, from_user_id").in("event_id", ids) : { data: [] };
  const people: FriendCard[] = ((cards ?? []) as { user_id: string; handle: string; display_name: string | null; current_streak: number; relation: FriendCard["relation"] }[])
    .map((c) => ({ userId: c.user_id, handle: c.handle, name: c.display_name ?? c.handle, streak: c.current_streak, relation: c.relation }));
  const feed = (rows ?? []).filter((f) => f.activity_events).map((f) => {
    const mine = (bumps ?? []).filter((b) => b.event_id === f.event_id);
    return feedItemFrom(f.event_id, f.created_at, f.activity_events as unknown as ActivityEventRow, user.id, locale, mine.length, mine.some((b) => b.from_user_id === user.id));
  });
  return { name, member: { feed, people, userId: user.id } };
}
