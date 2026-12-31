/** What a handle may contain, applied while typing. The server checks again. */
export const cleanHandle = (s: string) => s.toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 30);
