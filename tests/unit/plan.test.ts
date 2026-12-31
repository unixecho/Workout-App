import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { canDo } from "@/lib/plan/gear";
import { generateWeek, type Equipment, type Goal } from "@/lib/plan/generate";
import { LEVELS, levelOffer, mainCount } from "@/lib/plan/level";
import { conflictsHard, selectSessionExercises, type ExerciseRow } from "@/lib/plan/exercises";
import { cueSteps, exerciseCue, exerciseName, sentence } from "@/lib/i18n/exercises";
import { GEAR } from "@/lib/validation";

type Row = ExerciseRow & { cue: string; mistakes: string[] };
const library = JSON.parse(readFileSync(new URL("./library.json", import.meta.url), "utf8")) as Row[];
const byId = new Map(library.map((e) => [e.id, e]));
const FOCUS = [["Chest", "Triceps", "Delts"], ["Back", "Biceps"], ["Quads", "Glutes"], ["Delts", "Arms"], ["Compound", "Core"], ["Back", "Hamstrings"], ["Cardio", "Core"], ["Core", "Mobility"]];
const LIMITS = [[], ["Knee"], ["Shoulder"], ["Back"], ["Knee", "Shoulder", "Back", "Wrist", "Ankle", "Hip", "Elbow", "Neck"]];

test("every plan fits the place, the gear and the body", () => {
  for (const goal of ["build_muscle", "endurance"] as Goal[]) for (const place of ["none", "park", "basic", "full_gym"] as Equipment[]) for (const gear of [[], ["bands"], ["barbell"], [...GEAR]]) for (const limits of LIMITS) for (const focus of FOCUS) {
    const rows = selectSessionExercises(focus, goal, place, limits, library, new Map(), gear);
    const at = `${place} ${gear} ${limits} ${focus}`;
    assert.equal(new Set(rows.map((r) => r.exercise_id)).size, rows.length, `repeats: ${at}`);
    assert.ok(rows.some((r) => !r.is_warmup && !r.is_cooldown), `empty: ${at}`);
    for (const r of rows) {
      const ex = byId.get(r.exercise_id)!;
      assert.ok(canDo(ex, place, gear), `${ex.slug} not possible: ${at}`);
      assert.ok(!conflictsHard(ex, limits), `${ex.slug} hurts: ${at}`);
    }
  }
});

test("someone with no limits always gets four main exercises", () => {
  for (const place of ["none", "park", "basic", "full_gym"] as Equipment[]) for (const focus of FOCUS) {
    const mains = selectSessionExercises(focus, "build_muscle", place, [], library).filter((r) => !r.is_warmup && !r.is_cooldown);
    assert.ok(mains.length === 4, `${place} ${focus}: ${mains.length}`);
  }
});

const GOALS: Goal[] = ["lose_weight", "build_muscle", "get_stronger", "endurance", "stay_healthy"];
const week = (n: number) => Array.from({ length: 7 }, (_, i) => i < n);

test("any goal, any number of days, any experience gets a full, honest week", () => {
  for (const goal of GOALS) for (const level of LEVELS) for (const place of ["none", "park", "basic", "full_gym"] as Equipment[]) for (let n = 1; n <= 7; n++) {
    const days = generateWeek(goal, week(n), level).filter((d) => !d.isRestDay);
    assert.equal(days.length, n);
    const worked = new Set<string>();
    for (const day of days) {
      const mains = selectSessionExercises(day.focusMuscles, goal, place, [], library, new Map(), [], { level, daysPerWeek: n }).filter((r) => !r.is_warmup && !r.is_cooldown);
      const at = `${goal} ${level} ${place} ${n}: ${day.sessionTitle}`;
      assert.equal(mains.length, mainCount(level, n), at);
      for (const r of mains) for (const m of byId.get(r.exercise_id)!.muscle_groups) worked.add(m);
      if (level === "new") for (const r of mains) {
        assert.ok(r.sets <= 2 && (r.reps_min ?? 10) >= 10, `too heavy: ${at}`);
        assert.ok(byId.get(r.exercise_id)!.difficulty < 3, `too hard: ${at} ${byId.get(r.exercise_id)!.slug}`);
      }
    }
    // Once a week or every day: legs, chest and back are never left out.
    for (const m of ["Quads", "Chest", "Back"]) if (goal !== "endurance" && !(n === 1 && place === "none" && m === "Back")) assert.ok(worked.has(m), `${m} never trained: ${goal} ${level} ${place} ${n}`);
  }
});

test("someone new starts on guided moves", () => {
  const first = selectSessionExercises(["Quads", "Chest", "Back", "Core"], "get_stronger", "full_gym", [], library, new Map(), [], { level: "new", daysPerWeek: 3 }).filter((r) => !r.is_warmup && !r.is_cooldown).map((r) => byId.get(r.exercise_id)!.slug);
  assert.deepEqual(first.slice(0, 3), ["leg-press", "chest-press-machine", "seated-row-machine"]);
});

test("the coach offers the next level, and an easier one after a break", () => {
  assert.deepEqual([levelOffer("new", 11, 2), levelOffer("new", 12, 2), levelOffer("returning", 6, 2), levelOffer("regular", 500, 2)], [null, "up", "up", null]);
  assert.deepEqual([levelOffer("regular", 80, 21), levelOffer("new", 20, 30), levelOffer("regular", 0, null)], ["ease", null, null]);
});

test("the coach learns from swaps", () => {
  const pick = (taste: Map<string, number>) => selectSessionExercises(["Chest", "Triceps"], "build_muscle", "full_gym", [], library, taste).filter((r) => !r.is_warmup && !r.is_cooldown).map((r) => r.exercise_id);
  const first = pick(new Map());
  assert.ok(!pick(new Map([[first[0], -2]])).includes(first[0]));
});

test("the whole library reads in Hebrew", () => {
  const latin = (s: string) => /[A-Za-z]{3,}/.test(s);
  for (const e of library) {
    assert.ok(!latin(exerciseName(e, "he")), `name: ${e.slug}`);
    assert.ok(!latin(exerciseCue({ slug: e.slug, form_cues: e.cue }, "he") ?? ""), `cue: ${e.slug}`);
    for (const m of e.mistakes) assert.ok(!latin(sentence(m, "he")), `mistake: ${m}`);
    for (const a of Object.values(e.adaptations)) if (!a.avoid) assert.ok(!latin(sentence(a.note, "he")), `note: ${a.note}`);
    assert.equal(exerciseName(e, "en"), e.name);
  }
  assert.deepEqual(cueSteps("body in one line; full range."), ["Body in one line", "Full range"]);
});
