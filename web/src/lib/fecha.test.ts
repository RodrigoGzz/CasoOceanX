import { test } from "node:test";
import assert from "node:assert/strict";
import { sumarDias } from "./fecha.ts";

test("sumarDias cruza fin de mes y de año", () => {
  assert.equal(sumarDias("2026-09-30", 1), "2026-10-01");
  assert.equal(sumarDias("2026-12-31", 1), "2027-01-01");
  assert.equal(sumarDias("2028-02-28", 1), "2028-02-29");
});
