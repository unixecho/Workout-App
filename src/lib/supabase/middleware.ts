import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { contentSecurityPolicy } from "@/lib/server/csp";

/** Pages anyone may open. Everything else needs a session (a guest one counts). */
const PUBLIC_EXACT = new Set(["/", "/robots.txt", "/sitemap.xml", "/opengraph-image", "/offline"]);
const PUBLIC_PREFIXES = ["/onboarding", "/auth", "/legal", "/library", "/api/cron", "/api/app", "/api/health", "/.well-known"];
export const isPublicPath = (path: string) => PUBLIC_EXACT.has(path) || PUBLIC_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));

/**
 * A write to our API sent by another site's page. Server actions already
 * compare Origin with Host themselves; route handlers do not.
 */
export function isCrossSiteWrite(request: Pick<NextRequest, "method" | "headers" | "nextUrl">): boolean {
  if (!request.nextUrl.pathname.startsWith("/api/") || ["GET", "HEAD", "OPTIONS"].includes(request.method)) return false;
  // The installed app: cookies mean nothing there, only its token does.
  if (request.nextUrl.pathname.startsWith("/api/app/")) return false;
  const origin = request.headers.get("origin");
  if (!origin) return false; // not a browser page: the route's own auth decides
  try {
    return new URL(origin).host !== request.headers.get("host");
  } catch {
    return true;
  }
}

/**
 * Per request: a script nonce, a fresh session cookie, and the front gate.
 * The gate is convenience, not the lock: rows are protected by RLS and every
 * action checks the user again.
 */
export async function updateSession(request: NextRequest) {
  if (isCrossSiteWrite(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce, process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NODE_ENV === "development");
  const forward = () => {
    const headers = new Headers(request.headers);
    headers.set("x-nonce", nonce);
    headers.set("content-security-policy", csp);
    return NextResponse.next({ request: { headers } });
  };
  const finish = (response: NextResponse) => {
    response.headers.set("content-security-policy", csp);
    return response;
  };

  let response = forward();
  const { pathname } = request.nextUrl;
  const open = isPublicPath(pathname);
  const hasSessionCookie = request.cookies.getAll().some((c) => c.name.startsWith("sb-"));
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return finish(response);
  // A first-time visitor to a public page costs no auth round trip.
  if (open && !hasSessionCookie) return finish(response);

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(toSet) {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = forward();
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();

  if (!user && !open) {
    const url = request.nextUrl.clone();
    url.pathname = "/onboarding";
    url.search = "";
    return finish(NextResponse.redirect(url));
  }
  return finish(response);
}
