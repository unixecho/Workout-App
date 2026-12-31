import { NextResponse } from "next/server";
import { getLocale } from "@/lib/i18n/server";
import { isAllowedPushEndpoint } from "@/lib/push/endpoint";
import { getSession } from "@/lib/server/guard";
import { logError } from "@/lib/server/log";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushSubscription } from "@/lib/validation";

const no = (status: number, error: string) => NextResponse.json({ error }, { status });

/** Remembers this browser for its owner. The table is closed to browsers, so it goes through here. */
export async function POST(request: Request) {
  const { user } = await getSession();
  if (!user) return no(401, "signed_out");
  const parsed = pushSubscription.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !isAllowedPushEndpoint(parsed.data.endpoint)) return no(400, "invalid");
  const admin = createAdminClient();
  const { count } = await admin.from("push_subscriptions").select("endpoint", { count: "exact", head: true }).eq("user_id", user.id);
  if ((count ?? 0) >= 20) return no(429, "slow_down");
  const { endpoint, keys } = parsed.data;
  const { error } = await admin.from("push_subscriptions").upsert({ endpoint, user_id: user.id, p256dh: keys.p256dh, auth: keys.auth, locale: await getLocale() }, { onConflict: "endpoint" });
  if (error) { logError("push save", error); return no(500, "failed"); }
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const { user } = await getSession();
  if (!user) return no(401, "signed_out");
  const body = (await request.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint !== "string") return no(400, "invalid");
  await createAdminClient().from("push_subscriptions").delete().eq("user_id", user.id).eq("endpoint", body.endpoint);
  return NextResponse.json({ ok: true });
}
