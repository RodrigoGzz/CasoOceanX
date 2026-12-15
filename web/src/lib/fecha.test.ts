import { test } from "node:test";
import assert from "node:assert/strict";
import { elegirMes, sumarDias } from "./fecha.ts";

test("sumarDias cruza fin de mes y de año", () => {
  assert.equal(sumarDias("2026-09-30", 1), "2026-10-01");
  assert.equal(sumarDias("2026-12-31", 1), "2027-01-01");
  assert.equal(sumarDias("2028-02-28", 1), "2028-02-29");
});

test("elegirMes: el de la URL, si no el actual, si no el último con datos", () => {
  const meses = ["2026-09", "2026-10"];
  assert.equal(elegirMes(meses, "2026-09", "2026-10-15"), "2026-09");
  assert.equal(elegirMes(meses, "2099-01", "2026-10-15"), "2026-10"); // mes sin datos en la URL
  assert.equal(elegirMes(meses, undefined, "2026-12-14"), "2026-10");
  assert.equal(elegirMes([], undefined, "2026-12-14"), "2026-12");
});
