import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { canDo } from "@/lib/plan/gear";
import type { Equipment, Goal } from "@/lib/plan/generate";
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
