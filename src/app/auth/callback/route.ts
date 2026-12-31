import { readReturn } from "@/lib/auth-return";
import { createClient } from "@/lib/supabase/server";
import { NextResponse, type NextRequest } from "next/server";

/** OAuth return address (docs/TD.md § Auth flow). Trades the one-time code for a session cookie. */
export async function GET(request: NextRequest) {
  // Relative Location: the browser stays on the host it is already on.
  const go = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });
  const { next, code, problem } = readReturn(request.nextUrl.searchParams);
  if (problem) return go(problem);
  if (!code) return go(next);

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("[auth] code exchange", error.code ?? error.message);
    return go("/onboarding?auth=failed");
  }
  return go(next);
}
