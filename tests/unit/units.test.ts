import test from "node:test";
import assert from "node:assert/strict";
import { heightText, inchRows, poundRows, showWeight } from "../../src/lib/units";

test("the wheel shows every pound and inch once", () => {
  const pounds = poundRows(35, 200).map((kg) => showWeight(kg, "imperial"));
  assert.deepEqual(pounds, Array.from({ length: pounds.length }, (_, i) => 78 + i));
  const heights = inchRows(120, 220).map((cm) => heightText(cm, "imperial", "cm"));
  assert.equal(new Set(heights).size, heights.length);
  assert.deepEqual([heights[0], heights.at(-1)], ["4′0″", "7′2″"]);
});
