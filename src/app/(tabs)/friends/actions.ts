"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { ActionError, check, parse, rateLimit, requireMember, requireUser } from "@/lib/server/guard";
import { notifyUser } from "@/lib/push/social";
import * as v from "@/lib/validation";

/**
 * A friendship exists only because the other side said yes. The browser may
 * create a *request*; turning one into a friendship happens here, with the
 * service role, after checking that a pending request really exists.
 */
async function befriend(userId: string, requesterId: string): Promise<boolean> {
  const admin = createAdminClient();
  // Claim the pending request in one statement: a second click finds nothing.
  const { data: claimed, error } = await admin
    .from("friend_requests").update({ status: "accepted" })
    .eq("requester_id", requesterId).eq("addressee_id", userId).eq("status", "pending").select("id");
  check(error, "accept request");
  if (!claimed?.length) return false;

  const [a, b] = [userId, requesterId].sort();
  const { error: insertError } = await admin.from("friendships").upsert({ user_a: a, user_b: b }, { onConflict: "user_a,user_b", ignoreDuplicates: true });
  check(insertError, "create friendship");

  const { data: profiles } = await admin.from("profiles").select("user_id, display_name, handle, activity_visibility").in("user_id", [userId, requesterId]);
  const me = profiles?.find((p) => p.user_id === userId);
  const them = profiles?.find((p) => p.user_id === requesterId);
  await admin.from("activity_events").insert({
    user_id: userId,
    type: "friendship",
    // It names both people, so either one's "private" keeps it off friends' feeds.
    visible_to_friends: me?.activity_visibility !== "private" && them?.activity_visibility !== "private",
    payload: {
      actor_name: me?.display_name ?? me?.handle ?? "Someone",
      actor_handle: me?.handle ?? "",
      friend_name: them?.display_name ?? them?.handle ?? "a friend",
      friend_handle: them?.handle ?? "",
      friend_user_id: requesterId,
    },
  });
  await grantSocialBadge([userId, requesterId], "first_ally");
  await notifyUser(requesterId, "accepted", me?.display_name ?? me?.handle ?? "");
  return true;
}

async function grantSocialBadge(userIds: string[], key: string) {
  const admin = createAdminClient();
  const { data: badge } = await admin.from("badges").select("id").eq("key", key).maybeSingle();
  if (!badge) return;
  await admin.from("user_badges").upsert(
    userIds.map((user_id) => ({ user_id, badge_id: badge.id, earned_at: new Date().toISOString() })),
    { onConflict: "user_id,badge_id", ignoreDuplicates: true },
  );
}

export async function sendFriendRequest(addresseeId: string) {
  const { supabase, user } = await requireMember();
  const target = parse(v.uuid, addresseeId);
  if (target === user.id) throw new ActionError("invalid");
  await rateLimit(`friend-request:${user.id}`, 30, 86_400);

  // They already asked you: adding them back is a yes.
  if (await befriend(user.id, target)) return revalidatePath("/friends");

  const { count } = await supabase.from("friend_requests").select("id", { count: "exact", head: true }).eq("requester_id", user.id).eq("status", "pending");
  if ((count ?? 0) >= 20) throw new ActionError("slow_down");

  const { error } = await supabase.from("friend_requests").insert({ requester_id: user.id, addressee_id: target });
  if (error?.code === "23505") return revalidatePath("/friends"); // already asked
  check(error, "send request");
  const { data: me } = await supabase.from("profiles").select("display_name, handle").eq("user_id", user.id).single();
  await notifyUser(target, "request", me?.display_name ?? me?.handle ?? "");
  revalidatePath("/friends");
}

export async function respondToRequest(requesterId: string, accept: boolean) {
  const { user } = await requireMember();
  const from = parse(v.uuid, requesterId);
  if (accept === true) await befriend(user.id, from);
  else {
    const { error } = await createAdminClient()
      .from("friend_requests").update({ status: "declined" })
      .eq("requester_id", from).eq("addressee_id", user.id).eq("status", "pending");
    check(error, "decline request");
  }
  revalidatePath("/friends");
}

export async function cancelRequest(addresseeId: string) {
  const { supabase, user } = await requireMember();
  const { error } = await supabase.from("friend_requests").delete().eq("requester_id", user.id).eq("addressee_id", parse(v.uuid, addresseeId)).eq("status", "pending");
  check(error, "cancel request");
  revalidatePath("/friends");
}

export async function removeFriend(friendId: string) {
  const { supabase, user } = await requireMember();
  const [a, b] = [user.id, parse(v.uuid, friendId)].sort();
  const { error } = await supabase.from("friendships").delete().eq("user_a", a).eq("user_b", b);
  check(error, "remove friend");
  revalidatePath("/friends");
}

/** Blocking ends the friendship, drops open requests, and hides each from the other's search. */
export async function blockUser(userId: string) {
  const { user } = await requireMember();
  const target = parse(v.uuid, userId);
  if (target === user.id) throw new ActionError("invalid");
  const admin = createAdminClient();
  const { error } = await admin.from("user_blocks").upsert({ blocker_id: user.id, blocked_id: target }, { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true });
  check(error, "block");
  const [a, b] = [user.id, target].sort();
  await Promise.all([
    admin.from("friendships").delete().eq("user_a", a).eq("user_b", b),
    admin.from("friend_requests").delete().eq("requester_id", user.id).eq("addressee_id", target).eq("status", "pending"),
    admin.from("friend_requests").delete().eq("requester_id", target).eq("addressee_id", user.id).eq("status", "pending"),
  ]);
  revalidatePath("/friends");
}

export async function reportUser(userId: string, reason: string) {
  const { user } = await requireMember();
  await rateLimit(`report:${user.id}`, 10, 86_400);
  const { error } = await createAdminClient().from("user_reports").insert({
    reporter_id: user.id, reported_id: parse(v.uuid, userId), reason: parse(v.reportReason, reason),
  });
  check(error, "report");
}

export async function toggleFistBump(eventId: string, bumped: boolean) {
  const { supabase, user } = await requireMember();
  const event = parse(v.uuid, eventId);
  if (bumped === true) {
    const { error } = await supabase.from("fist_bumps").insert({ event_id: event, from_user_id: user.id });
    if (error?.code !== "23505") check(error, "bump");
    const { count } = await supabase.from("fist_bumps").select("event_id", { count: "exact", head: true }).eq("from_user_id", user.id);
    if ((count ?? 0) >= 25) await grantSocialBadge([user.id], "hype_machine");
  } else {
    const { error } = await supabase.from("fist_bumps").delete().eq("event_id", event).eq("from_user_id", user.id);
    check(error, "un-bump");
  }
}

/** A private nudge to one friend: at most 3 an hour to the same person. */
export async function pokeFriend(targetUserId: string) {
  const { supabase, user } = await requireMember();
  const target = parse(v.uuid, targetUserId);
  const [a, b] = [user.id, target].sort();
  const { data: friendship } = await supabase.from("friendships").select("user_a").eq("user_a", a).eq("user_b", b).maybeSingle();
  if (!friendship) throw new ActionError("forbidden");
  await rateLimit(`poke:${user.id}:${target}`, 3, 3600);

  const { data: me } = await supabase.from("profiles").select("display_name, handle").eq("user_id", user.id).single();
  const name = me?.display_name ?? me?.handle ?? "A friend";
  const { error } = await createAdminClient().from("activity_events").insert({
    user_id: user.id, type: "poke", visible_to_friends: false,
    payload: { actor_name: name, actor_handle: me?.handle ?? "", target_user_id: target },
  });
  check(error, "poke");
  await notifyUser(target, "poke", name);
}

/** Who I blocked, for the unblock list in Profile. */
export async function unblockUser(userId: string) {
  const { user } = await requireUser();
  const { error } = await createAdminClient().from("user_blocks").delete().eq("blocker_id", user.id).eq("blocked_id", parse(v.uuid, userId));
  check(error, "unblock");
  revalidatePath("/profile");
}
