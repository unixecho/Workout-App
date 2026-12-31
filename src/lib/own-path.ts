/** Only paths of our own site, whatever a link or a notification claims. */
export function ownPath(value: unknown): string | null {
  return typeof value === "string" && /^\/(?![/\\])[\w\-./?=&%]*$/.test(value) ? value : null;
}
