import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { framesOf, moveFor, shownMistake } from "@/lib/figure3d/moves";
import { len, poseAt, SIZE, solve, sub, type Pose } from "@/lib/figure3d/solver";

const library = JSON.parse(readFileSync(new URL("./library.json", import.meta.url), "utf8")) as { slug: string; pattern: string; mistakes: string[] }[];

test("every exercise in the library has a 3D move", () => {
  assert.deepEqual(library.filter((e) => !moveFor(e.slug, e.pattern)).map((e) => e.slug), []);
});

test("limbs keep their length, nothing sinks into the floor, hands and feet arrive", () => {
  const problems = new Set<string>();
  for (const e of library) {
    const move = moveFor(e.slug, e.pattern)!;
    for (const wrong of [false, true]) {
      const frames = framesOf(move, wrong);
      const reach = (p: Pose, name: string) => {
        const s = solve(p);
        const pairs = [["hand", p.hr ? undefined : p.hand, s.arms[0]], ["handL", p.hr || p.hrL ? undefined : p.handL, s.arms[1]], ["foot", p.foot, s.legs[0]], ["footL", p.footL, s.legs[1]]] as const;
        for (const [n, want, limb] of pairs) if (want && len(sub(want, limb.end)) > 0.09) problems.add(`${name}: ${n} misses by ${len(sub(want, limb.end)).toFixed(2)}`);
      };
      frames.forEach((p, i) => reach(p, `${e.slug}${wrong ? " (mistake)" : ""} #${i}`));
      for (let i = 0; i <= 40; i++) {
        const s = solve(poseAt(frames, i / 40, move.flow === true));
        const name = `${e.slug}${wrong ? " (mistake)" : ""} @${i}`;
        for (const [l, a, b] of [[s.arms, SIZE.upperArm, SIZE.forearm], [s.legs, SIZE.thigh, SIZE.shin]] as const) for (const x of l) {
          if (Math.abs(len(sub(x.mid, x.root)) - a) > 0.004 || Math.abs(len(sub(x.end, x.mid)) - b) > 0.004) problems.add(`${name}: limb stretched`);
        }
        if (move.roll) continue;
        const low = Math.min(s.hip[1], s.chest[1], s.head[1], ...s.arms.flatMap((x) => [x.mid[1], x.end[1]]), ...s.legs.flatMap((x) => [x.mid[1], x.end[1]]), ...s.toes.map((t) => t[1] + 0.03));
        if (low < -0.03) problems.add(`${e.slug}${wrong ? " (mistake)" : ""}: ${low.toFixed(2)} below the floor`);
      }
    }
  }
  assert.deepEqual([...problems], []);
});

test("a mistake is shown only in the exercise's own words", () => {
  let shown = 0;
  for (const e of library) {
    const text = shownMistake(moveFor(e.slug, e.pattern)!, e.mistakes);
    if (text) { shown++; assert.ok(e.mistakes.includes(text)); }
  }
  assert.ok(shown >= 60, `only ${shown} exercises can show their mistake`);
});
