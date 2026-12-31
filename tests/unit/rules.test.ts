import assert from "node:assert/strict";
import { test } from "node:test";
import { ownPath } from "@/lib/own-path";
import { cleanHandle } from "@/lib/handle";
import { isAllowedPushEndpoint } from "@/lib/push/endpoint";
import { contentSecurityPolicy } from "@/lib/server/csp";
import { creditDay, liveStreak, type StreakState } from "@/lib/streak";
import { addDays, localNow, safeTimeZone, startOfLocalDay, weekdayOf, weekStartOf } from "@/lib/time";
import { showWeight, toKg } from "@/lib/units";
import { en } from "@/lib/i18n/dictionaries/en";
import { he } from "@/lib/i18n/dictionaries/he";

const MWF = [0, 2, 4];
const s = (over: Partial<StreakState>): StreakState => ({ current: 5, longest: 9, freezes: 0, last: "2026-01-05", ...over }); // a Monday

test("the day belongs to the person's own clock", () => {
  const at = new Date("2026-01-04T22:30:00Z");
  assert.deepEqual([localNow("Asia/Jerusalem", at).date, localNow("America/New_York", at).date], ["2026-01-05", "2026-01-04"]);
  assert.equal(localNow("Asia/Jerusalem", at).weekday, 0);
  assert.equal(startOfLocalDay("2026-01-05", "Asia/Jerusalem").toISOString(), "2026-01-04T22:00:00.000Z");
  // The clock change (27 March 2026) must not move midnight.
  assert.equal(startOfLocalDay("2026-03-28", "Asia/Jerusalem").toISOString(), "2026-03-27T21:00:00.000Z");
  assert.equal(safeTimeZone("Not/AZone"), "Asia/Jerusalem");
  assert.equal(weekStartOf("2026-01-11"), "2026-01-05");
  assert.deepEqual([addDays("2026-02-28", 1), weekdayOf("2026-01-04")], ["2026-03-01", 6]);
});

test("rest days never break a streak", () => {
  assert.equal(liveStreak(s({}), "2026-01-07", MWF), 5);
  assert.equal(creditDay(s({}), "2026-01-07", MWF, 3).current, 7); // Tue counted
});
test("a missed training day breaks it, unless a freeze is banked", () => {
  assert.equal(liveStreak(s({}), "2026-01-08", MWF), 0);
  assert.equal(liveStreak(s({ freezes: 1 }), "2026-01-08", MWF), 5);
  const saved = creditDay(s({ freezes: 1 }), "2026-01-09", MWF, 3);
  assert.deepEqual([saved.current, saved.freezes, saved.frozeDays], [8, 0, 1]);
  assert.equal(creditDay(s({}), "2026-01-09", MWF, 3).current, 1);
});
test("one credit a day, and the best is kept", () => {
  assert.equal(creditDay(s({}), "2026-01-05", MWF, 3).current, 5);
  assert.equal(creditDay(s({}), "2026-01-04", MWF, 3).current, 5);
  assert.equal(creditDay(s({ last: null, current: 0 }), "2026-01-05", MWF, 1).longest, 9);
  assert.equal(creditDay(s({ freezes: 2 }), "2026-01-06", MWF, 7).freezes, 2);
});

test("weights survive the trip between units", () => {
  for (let lb = 5; lb <= 500; lb += 5) assert.equal(showWeight(toKg(lb, "imperial"), "imperial"), lb);
  assert.equal(showWeight(62.5, "metric"), 62.5);
});

test("push goes only to real push services", () => {
  for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x"]) assert.ok(isAllowedPushEndpoint(ok), ok);
  for (const bad of ["http://fcm.googleapis.com/x", "https://169.254.169.254/", "https://evil.com/.googleapis.com", "https://googleapis.com.evil.com/x", "https://fcm.googleapis.com:8443/x", "https://a@fcm.googleapis.com/x", "nope", null]) assert.ok(!isAllowedPushEndpoint(bad), String(bad));
});

test("links from outside stay inside", () => {
  assert.equal(ownPath("/today?x=1"), "/today?x=1");
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "/\t/evil.com", "", null, 5]) assert.equal(ownPath(bad), null, String(bad));
});

test("the page may run only its own scripts", () => {
  const csp = contentSecurityPolicy("abc", "https://x.supabase.co", false);
  assert.match(csp, /script-src 'self' 'nonce-abc' 'strict-dynamic';/);
  for (const must of ["object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'"]) assert.ok(csp.includes(must), must);
  assert.ok(!/script-src[^;]*unsafe/.test(csp));
});

test("handles come out valid or empty", () => {
  for (const raw of ["Dana Cohen", "דנה", "a__b..c", "@Me!", "x".repeat(80)]) assert.match(cleanHandle(raw), /^[a-z0-9._]{0,30}$/);
});

test("both languages say the same things", () => {
  const same = (a: unknown, b: unknown, path: string) => {
    if (typeof a === "function") return assert.equal(typeof b, "function", path);
    if (Array.isArray(a)) return assert.equal((b as unknown[]).length, a.length, path);
    if (a && typeof a === "object") for (const [k, v] of Object.entries(a)) { assert.ok(b && k in (b as object), `${path}.${k}`); same(v, (b as Record<string, unknown>)[k], `${path}.${k}`); }
  };
  same(en, he, "t");
});
