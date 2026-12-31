import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isAppOrigin } from "@/lib/app-origins";
import { readReturn } from "@/lib/auth-return";

const read = (f: string) => readFileSync(f, "utf8");

test("the phone app can reach every action, and each name means one thing", () => {
  const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "src/app"], { encoding: "utf8" }).trim().split("\n").filter((f) => f.endsWith("/actions.ts"));
  const registry = read("src/lib/server/app-actions.ts");
  const names = files.flatMap((f) => {
    assert.ok(registry.includes(`"@/${f.slice(4, -3)}"`), `${f} is missing in app-actions.ts`);
    return [...read(f).matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)].map((m) => m[1]);
  });
  assert.ok(names.length > 25);
  assert.equal(new Set(names).size, names.length, "two actions share a name");
});

test("only the installed app's own pages may call its door", () => {
  assert.ok(isAppOrigin("capacitor://localhost") && isAppOrigin("https://localhost"));
  for (const bad of [null, "null", "https://evil.com", "http://localhost", "https://localhost.evil.com", "https://localhost:3000", "capacitor://evil"]) assert.ok(!isAppOrigin(bad), String(bad));
});

test("signing in returns only to our own screens", () => {
  const go = (q: string) => readReturn(new URLSearchParams(q));
  assert.deepEqual(go("code=abc&next=/welcome"), { next: "/welcome", code: "abc", problem: null });
  assert.equal(go("code=abc&next=https://evil.com").next, "/onboarding");
  assert.equal(go("error=access_denied&next=/welcome&code=abc").problem, "/profile?auth=cancelled");
  assert.equal(go("error=%3Cscript%3E").problem, "/onboarding?auth=failed");
});
