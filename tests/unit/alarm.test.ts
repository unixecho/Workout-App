import assert from "node:assert/strict";
import { test } from "node:test";
import { describe, merge } from "../../scripts/alarm.mjs";

test("the alarm stays open until every group of checks is fine", () => {
  let body = describe(merge(null, "Live site", ["front page"]), "https://x");
  body = describe(merge(body, "Daily run", ["phone app"]), "https://x");
  assert.deepEqual(merge(body, "Live site", []), { "Daily run": ["phone app"] });
  body = describe(merge(body, "Live site", []), "https://x");
  assert.ok(!body.includes("front page"));
  assert.deepEqual(merge(body, "Daily run", []), {});
});
