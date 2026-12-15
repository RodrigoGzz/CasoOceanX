import { test } from "node:test";
import assert from "node:assert/strict";
import { resumirMes } from "./resumen.ts";

test("junta ventas del mismo día y ordena productos por dinero", () => {
  const r = resumirMes(
    [
      { fecha: "2026-09-02", total: "100.50", notas: null },
      { fecha: "2026-09-01", total: 50, notas: "se fue la luz" },
      { fecha: "2026-09-02", total: 20, notas: null }, // otra cajera, mismo día
    ],
    [
      { cantidad: 2, subtotal: "36", producto: "Concha vainilla" },
      { cantidad: "1.5", subtotal: 270, producto: "Galleta surtida (kg)" },
      { cantidad: 1, subtotal: 18, producto: "Concha vainilla" },
    ],
  );

  assert.equal(r.totalMes, 170.5);
  assert.deepEqual(r.porDia.map((d) => [d.fecha, d.total]), [["2026-09-01", 50], ["2026-09-02", 120.5]]);
  assert.deepEqual(r.porDia[0].notas, ["se fue la luz"]);
  assert.deepEqual(r.porProducto.map((p) => [p.producto, p.cantidad, p.total]), [
    ["Galleta surtida (kg)", 1.5, 270],
    ["Concha vainilla", 3, 54],
  ]);
});
