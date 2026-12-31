import assert from "node:assert/strict";
import { test } from "node:test";
import { isBehind, presetFor, suggestedKinds } from "@/lib/coach/fuel";
import { coachLine, isQuiet, planDay, type CoachContext } from "@/lib/coach/nudges";
import { usualGap } from "@/lib/plan/level";
import { estimateOneRepMax, newRecords, normalizeSets, suggest as suggestOn, type PastSession, type Target } from "@/lib/coach/progression";

const suggest = (t: Target, h: PastSession[], today = "2026-01-04") => suggestOn(t, h, today);
const bench: Target = { doseType: "reps", sets: 3, repsMin: 8, repsMax: 12, seconds: null, load: "barbell" };
const did = (reps: number, weight?: number, sets = 3, effort: number | null = null) => ({ date: "2026-01-01", effort, sets: Array.from({ length: sets }, () => ({ reps, weight })) });

test("weights go up only when every rep was earned", () => {
  assert.deepEqual([suggest(bench, []).reason, suggest(bench, []).weight], ["first", null]);
  const up = suggest(bench, [did(12, 60)]);
  assert.deepEqual([up.reason, up.weight, up.reps], ["add_weight", 62.5, 8]);
  assert.deepEqual([suggest(bench, [did(10, 60)]).reason, suggest(bench, [did(10, 60)]).reps], ["add_reps", 11]);
  assert.equal(suggest(bench, [did(12, 60, 2)]).reason, "repeat"); // a set was skipped
});

test("how hard it felt changes the next target", () => {
  assert.equal(suggest(bench, [did(12, 60, 3, 1)]).weight, 65);
  assert.deepEqual([suggest(bench, [did(12, 60, 3, 3)]).reason, suggest(bench, [did(12, 60, 3, 3)]).weight], ["repeat", 60]);
});

test("two sessions under the range back the weight off", () => {
  assert.equal(suggest(bench, [did(6, 60)]).reason, "repeat");
  const back = suggest(bench, [did(6, 60), did(7, 60)]);
  assert.equal(back.reason, "back_off");
  assert.ok(back.weight! < 60 && back.weight! >= 52.5);
});

test("once a week is a rhythm, not a miss", () => {
  assert.equal(coachLine({ ...base, daysSinceLast: 7, usualGap: 7 }, 9).kind, "training");
  assert.equal(coachLine({ ...base, daysSinceLast: 8, usualGap: 7 }, 9).kind, "missed");
  assert.equal(coachLine({ ...base, daysSinceLast: 4, usualGap: 3 }, 9).kind, "missed");
  assert.deepEqual([usualGap([2]), usualGap([0, 2, 4]), usualGap([0, 1, 2, 3, 4]), usualGap([])], [7, 3, 3, 7]);
});

test("after a long pause the weight starts lower", () => {
  assert.deepEqual([suggest(bench, [did(12, 100)], "2026-01-25").reason, suggest(bench, [did(12, 100)], "2026-01-25").weight], ["comeback", 90]);
  assert.equal(suggest(bench, [did(12, 100)], "2026-08-01").weight, 70);
  assert.equal(suggest(bench, [did(12, 100)], "2026-01-15").reason, "add_weight");
});

test("bodyweight adds reps, holds add seconds", () => {
  assert.deepEqual([suggest({ ...bench, load: "bodyweight" }, [did(12)]).weight, suggest({ ...bench, load: "bodyweight" }, [did(12)]).reps], [null, 13]);
  const plank = suggest({ doseType: "time", sets: 3, repsMin: null, repsMax: null, seconds: 30, load: "bodyweight" }, [{ date: "x", sets: [{ seconds: 30 }, { seconds: 31 }, { seconds: 30 }] }]);
  assert.deepEqual([plank.reason, plank.seconds], ["add_time", 36]);
});

test("records need something to beat, and old logs still read", () => {
  const now = [{ exerciseId: "a", sets: [{ reps: 5, weight: 80 }] }, { exerciseId: "b", sets: [{ reps: 5, weight: 50 }] }];
  assert.deepEqual(newRecords(now, new Map([["a", 75]])), [{ exerciseId: "a", weight: 80, previous: 75 }]);
  assert.deepEqual(normalizeSets([10, { reps: 8, weight: 20 }, null, "x"]), [{ reps: 10 }, { reps: 8, weight: 20 }]);
  assert.equal(estimateOneRepMax([{ reps: 1, weight: 100 }]), 100);
  assert.equal(estimateOneRepMax([{ reps: 30, weight: 40 }]), null);
});

const base: CoachContext = {
  locale: "en", tone: "coach", name: "Dana", why: "Keep up with my kids", quietStart: 22, quietEnd: 8, reminderHour: 17, trainingOn: true, streakOn: true, fuelOn: true,
  streak: 5, daysSinceLast: 1, usualGap: 3, today: { title: "Legs", minutes: 45, state: "todo" }, nextTitle: "Push", fuel: [],
};
const water = { id: "w", kind: "water" as const, name: null, unit: "ml" as const, dailyTarget: 2500, step: 250, remindHours: [7, 10, 13, 16, 19, 23], total: 0 };

test("quiet hours hold, past midnight too", () => {
  assert.deepEqual([23, 3, 8, 21].map((h) => isQuiet(h, 22, 8)), [true, true, false, false]);
  for (const tone of ["gentle", "coach", "relentless"] as const) for (const [quietStart, quietEnd] of [[22, 8], [18, 10], [0, 7]] as const) {
    const all = planDay({ ...base, tone, quietStart, quietEnd, fuel: [water] });
    assert.ok(all.every((n) => !isQuiet(n.hour, quietStart, quietEnd)), `${tone} ${quietStart}-${quietEnd}`);
  }
});

test("the tone decides how much it nags", () => {
  const count = (tone: CoachContext["tone"]) => planDay({ ...base, tone }).length;
  assert.equal(count("gentle"), 1);
  assert.ok(count("gentle") < count("coach") && count("coach") < count("relentless"));
  assert.ok(count("relentless") <= 5);
});

test("it stops once you've trained, on rest days, and when switched off", () => {
  assert.deepEqual(planDay({ ...base, today: { ...base.today!, state: "done" } }), []);
  assert.deepEqual(planDay({ ...base, today: null }), []);
  assert.deepEqual(planDay({ ...base, trainingOn: false, streakOn: false, fuelOn: false, fuel: [water] }), []);
});

test("every nudge has a unique key and says something, in both languages", () => {
  for (const locale of ["en", "he"] as const) for (const tone of ["gentle", "coach", "relentless"] as const) for (const daysSinceLast of [null, 1, 6]) {
    const all = planDay({ ...base, locale, tone, daysSinceLast, fuel: [water] });
    assert.equal(new Set(all.map((n) => n.key)).size, all.length);
    for (const n of [...all, coachLine({ ...base, locale, tone, daysSinceLast }, 18)]) assert.ok(n.title && n.body && !/undefined|null|NaN/.test(n.title + n.body), JSON.stringify(n));
  }
});

test("drinking on schedule keeps the coach quiet", () => {
  assert.equal(isBehind({ kind: "water", total: 1300, dailyTarget: 2500 }, 13), false);
  assert.equal(isBehind({ kind: "water", total: 250, dailyTarget: 2500 }, 16), true);
  assert.equal(isBehind({ kind: "creatine", total: 5, dailyTarget: 5 }, 9), false);
});

test("targets stay in a sensible range, and creatine is for adults", () => {
  for (const weightKg of [35, 72, 200]) {
    const w = presetFor("water", { weightKg, age: 30, goal: null }).dailyTarget;
    assert.ok(w >= 1500 && w <= 4000);
    assert.ok(presetFor("protein", { weightKg, age: 30, goal: "build_muscle" }).dailyTarget <= 220);
  }
  for (const age of [null, 13, 17]) assert.ok(!suggestedKinds({ weightKg: 60, age, goal: null }).some((k) => k === "creatine" || k === "aminos"));
});
