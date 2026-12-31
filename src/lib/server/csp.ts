/** The page's own rules about what it may load. Pure, so it can be tested. */
export function contentSecurityPolicy(nonce: string, supabaseUrl: string | undefined, dev: boolean): string {
  const api = supabaseUrl ? new URL(supabaseUrl) : null;
  const live = api ? ` ${api.origin} ${api.protocol === "https:" ? "wss" : "ws"}://${api.host}` : "";
  return [
    "default-src 'self'",
    // Only scripts we stamped with this request's nonce run, and what they load.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    // Components style with the style attribute; a stylesheet cannot run code.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.googleusercontent.com",
    "font-src 'self' data:",
    `connect-src 'self'${live}${dev ? " ws:" : ""}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    ...(dev || api?.protocol === "http:" ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}
