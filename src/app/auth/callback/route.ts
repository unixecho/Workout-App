import { createClient } from "@/lib/supabase/server";
import { NextResponse, type NextRequest } from "next/server";

/** Places a sign-in may return to. Anything else is ignored (no open redirect). */
const NEXT = new Set(["/today", "/profile", "/onboarding", "/friends", "/welcome"]);

/**
 * OAuth return address (docs/TD.md § Auth flow). Trades the one-time code for
 * a session cookie. Errors travel as our own short code: the text in the URL
 * is anyone's to write, so it is never shown.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const wanted = searchParams.get("next") ?? "";
  const next = NEXT.has(wanted) ? wanted : "/onboarding";
  // Relative Location: the browser stays on the host it is already on.
  const go = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });

  const errorCode = searchParams.get("error_code") ?? searchParams.get("error");
  if (errorCode) {
    const known = errorCode === "identity_already_exists" ? "exists" : errorCode === "access_denied" ? "cancelled" : "failed";
    return go(`${next === "/welcome" ? "/profile" : "/onboarding"}?auth=${known}`);
  }
  const code = searchParams.get("code");
  if (!code) return go(next);

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("[auth] code exchange", error.code ?? error.message);
    return go("/onboarding?auth=failed");
  }
  return go(next);
}
