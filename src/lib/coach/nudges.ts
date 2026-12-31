import type { Locale } from "@/lib/i18n";
import { localeTag } from "@/lib/i18n";
import type { Tone } from "@/lib/validation";
import { COACH_COPY, type Line } from "./copy";
import { isBehind, type FuelItem } from "./fuel";

/**
 * The one place that decides when the coach speaks. Pure, so the card on the
 * Today screen, the phone's own scheduled notifications and web push all say
 * the same thing, and it can be tested without a clock.
 */
export interface CoachContext {
  locale: Locale;
  tone: Tone;
  name: string;
  why: string | null;
  quietStart: number;
  quietEnd: number;
  reminderHour: number;
  trainingOn: boolean; // workout reminders wanted
  streakOn: boolean;
  fuelOn: boolean;
  streak: number;
  daysSinceLast: number | null; // null = never trained
  usualGap: number; // longest normal pause: 7 for someone who trains once a week
  today: { title: string; minutes: number; state: "todo" | "open" | "done" } | null; // null = rest day
  nextTitle: string | null;
  fuel: FuelItem[];
}

export interface Nudge extends Line {
  key: string; // stable per day: sent at most once
  hour: number;
  kind: "training" | "streak" | "fuel";
  url: string;
}

const DAILY_CAP: Record<Tone, number> = { gentle: 1, coach: 3, relentless: 5 };
const FUEL_CAP: Record<Tone, number> = { gentle: 2, coach: 4, relentless: 8 };

/** Quiet hours may wrap past midnight (22 → 8). Equal start and end = never quiet. */
export function isQuiet(hour: number, start: number, end: number): boolean {
  if (start === end) return false;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

export function fuelName(item: Pick<FuelItem, "kind" | "name">, locale: Locale): string {
  return item.name ?? COACH_COPY[locale].kinds[item.kind];
}
export function amountLabel(n: number, unit: string, locale: Locale): string {
  const c = COACH_COPY[locale];
  const value = Math.round(n * 10) / 10;
  if (unit === "ml" && value >= 1000) return `${(value / 1000).toLocaleString(localeTag(locale), { maximumFractionDigits: 2 })} ${locale === "he" ? "ליטר" : "L"}`;
  return unit === "x" ? `×${value}` : `${value.toLocaleString(localeTag(locale))} ${c.units[unit] ?? unit}`;
}

/** Everything the coach would say today, in order. Callers filter by time. */
export function planDay(c: CoachContext): Nudge[] {
  const copy = COACH_COPY[c.locale];
  const out: Nudge[] = [];
  const url = "/today";
  if (c.today && c.today.state !== "done") {
    const s = { title: c.today.title, minutes: c.today.minutes, streak: c.streak, why: c.why, name: c.name };
    const training: Nudge[] = [];
    if (c.trainingOn) {
      const away = c.daysSinceLast !== null && c.daysSinceLast > Math.max(3, c.usualGap);
      const morningHour = Math.max(c.quietEnd, 8);
      if (away) training.push({ key: "missed", hour: morningHour, kind: "training", url, ...copy.missed[c.tone]({ ...s, days: c.daysSinceLast! }) });
      else if (c.tone !== "gentle" && c.reminderHour - morningHour >= 3) training.push({ key: "morning", hour: morningHour, kind: "training", url, ...copy.morning[c.tone](s) });
      training.push({ key: "time", hour: c.reminderHour, kind: "training", url, ...(c.today.state === "open" ? copy.resume(s) : copy.time[c.tone](s)) });
      if (c.tone !== "gentle") training.push({ key: "follow-1", hour: c.reminderHour + 2, kind: "training", url, ...copy.followUp[c.tone](s) });
      if (c.tone === "relentless") training.push({ key: "follow-2", hour: c.reminderHour + 3, kind: "training", url, ...copy.time.relentless(s) });
    }
    if (c.streakOn && c.streak >= 2) {
      const last = isQuiet(20, c.quietStart, c.quietEnd) ? (c.quietStart + 23) % 24 : 20;
      if (last > c.reminderHour) training.push({ key: "streak", hour: last, kind: "streak", url, ...copy.streakRisk[c.tone](s) });
    }
    // A streak warning is worth more than a second reminder in the same hour.
    const audible = training.filter((n) => n.hour < 24 && !isQuiet(n.hour, c.quietStart, c.quietEnd));
    const byHour = new Map<number, Nudge>();
    for (const n of audible) if (!byHour.has(n.hour) || n.kind === "streak") byHour.set(n.hour, n);
    const wanted = [...byHour.values()].sort((a, b) => a.hour - b.hour);
    const rank = (n: Nudge) => ["time", "streak", "missed", "morning", "follow-1", "follow-2"].indexOf(n.key);
    const kept = new Set([...wanted].sort((a, b) => rank(a) - rank(b)).slice(0, DAILY_CAP[c.tone]));
    out.push(...wanted.filter((n) => kept.has(n)));
  }
  if (c.fuelOn) {
    const fuel: Nudge[] = c.fuel.flatMap((item) =>
      item.remindHours
        .filter((h) => !isQuiet(h, c.quietStart, c.quietEnd) && isBehind(item, h, c.tone))
        .map((hour): Nudge => ({
          key: `fuel-${item.id}-${hour}`, hour, kind: "fuel", url: "/fuel",
          ...copy.fuel(item.kind, fuelName(item, c.locale), amountLabel(item.dailyTarget - item.total, item.unit, c.locale), c.tone),
        })),
    );
    // Two supplements in one hour is one buzz, not two: later ones shift out.
    fuel.sort((a, b) => a.hour - b.hour);
    const hours = new Set<number>();
    out.push(...fuel.filter((n) => !hours.has(n.hour) && hours.add(n.hour)).slice(0, FUEL_CAP[c.tone]));
  }
  return out.sort((a, b) => a.hour - b.hour);
}

/** The line on the Today card right now: always something true, never empty. */
export function coachLine(c: CoachContext, hour: number): Line & { kind: "training" | "streak" | "rest" | "done" | "missed" } {
  const copy = COACH_COPY[c.locale];
  if (!c.today) return { kind: "rest", ...copy.rest({ next: c.nextTitle }) };
  const s = { title: c.today.title, minutes: c.today.minutes, streak: c.streak, why: c.why, name: c.name };
  if (c.today.state === "done") return { kind: "done", ...copy.done(s) };
  if (c.today.state === "open") return { kind: "training", ...copy.resume(s) };
  if (c.daysSinceLast !== null && c.daysSinceLast > Math.max(3, c.usualGap)) return { kind: "missed", ...copy.missed[c.tone]({ ...s, days: c.daysSinceLast }) };
  if (c.streak >= 2 && hour >= 18) return { kind: "streak", ...copy.streakRisk[c.tone](s) };
  if (hour >= c.reminderHour) return { kind: "training", ...copy.time[c.tone](s) };
  return { kind: "training", ...copy.morning[c.tone](s) };
}
