/**
 * "Today" belongs to the person, not to the server (which runs in UTC). The
 * browser stores its time zone in a cookie; every date decision goes through
 * these helpers. Pure and shared by server, client and tests.
 */
export const TZ_COOKIE = "repup-tz";
export const DEFAULT_TZ = "Asia/Jerusalem";

export function safeTimeZone(tz: string | null | undefined): string {
  if (!tz || tz.length > 64) return DEFAULT_TZ;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_TZ;
  }
}

export interface LocalNow {
  date: string; // YYYY-MM-DD
  hour: number;
  minute: number;
  weekday: number; // 0 = Monday … 6 = Sunday (storage canon)
}

export function localNow(tz: string, at: Date = new Date()): LocalNow {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(at).map((p) => [p.type, p.value]),
  );
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return { date, hour: Number(parts.hour), minute: Number(parts.minute), weekday: weekdayOf(date) };
}

/** Monday-first weekday of a plain date. */
export const weekdayOf = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

/** Monday of the week that contains `date`. */
export const weekStartOf = (date: string) => addDays(date, -weekdayOf(date));

/** The instant a local calendar day begins, for querying UTC timestamps. */
export function startOfLocalDay(date: string, tz: string): Date {
  const guess = Date.parse(`${date}T00:00:00Z`);
  // The zone's offset at that moment; applied twice so a DST change is right.
  const offset = (ms: number) => {
    const l = localNow(tz, new Date(ms));
    return Date.parse(`${l.date}T${String(l.hour).padStart(2, "0")}:${String(l.minute).padStart(2, "0")}:00Z`) - ms;
  };
  return new Date(guess - offset(guess - offset(guess)));
}
