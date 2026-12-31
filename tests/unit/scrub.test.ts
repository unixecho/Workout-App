import assert from "node:assert/strict";
import { test } from "node:test";
import { scrub } from "@/lib/scrub";

test("the error log keeps what broke and loses who it happened to", () => {
  const dirty = `dana.cohen@example.com 3f2504e0-4f89-41d3-9a0c-0305e82c3301 eyJhbGciOi.eyJzdWIi.abc https://x.supabase.co/rest?u=1 "Dana" 'secret note' דנה כהן 054-123-4567 10.0.0.1 Key (handle)=(dana_c)`;
  const clean = scrub(dirty);
  for (const part of ["dana", "cohen", "example", "3f2504e0", "eyJ", "supabase", "secret", "דנה", "4567", "10.0"]) assert.ok(!clean.toLowerCase().includes(part.toLowerCase()), `${part} is still in: ${clean}`);
  assert.equal(scrub('23505 duplicate key value violates unique constraint "plans_pkey"'), '23505 duplicate key value violates unique constraint "plans_pkey"');
  assert.equal(scrub('relation "error_log" does not exist'), 'relation "error_log" does not exist');
  assert.equal(scrub("x".repeat(900)).length, 300);
});
