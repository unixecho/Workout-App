/**
 * A push endpoint is a URL the browser hands us and the server later POSTs to.
 * Unchecked, anyone could make our server call an address of their choosing,
 * so only the browsers' own push services are accepted. Checked when saved and
 * again before sending.
 */
const PUSH_HOSTS = [".googleapis.com", ".push.apple.com", ".mozilla.com", ".mozaws.net", ".notify.windows.com"];

export function isAllowedPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1000) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password) return false;
  return PUSH_HOSTS.some((suffix) => url.hostname.toLowerCase().endsWith(suffix));
}
