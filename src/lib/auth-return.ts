/** Places a sign-in may return to. Anything else is ignored (no open redirect). */
const NEXT = new Set(["/today", "/profile", "/onboarding", "/friends", "/welcome"]);

/**
 * Reads the address Google or Apple sends people back to. Errors travel on as
 * our own short code: the text in the address is anyone's to write, so it is
 * never shown.
 */
export function readReturn(params: URLSearchParams): { next: string; code: string | null; problem: string | null } {
  const wanted = params.get("next") ?? "";
  const next = NEXT.has(wanted) ? wanted : "/onboarding";
  const error = params.get("error_code") ?? params.get("error");
  const known = error === "identity_already_exists" ? "exists" : error === "access_denied" ? "cancelled" : "failed";
  return { next, code: error ? null : params.get("code"), problem: error ? `${next === "/welcome" ? "/profile" : "/onboarding"}?auth=${known}` : null };
}
