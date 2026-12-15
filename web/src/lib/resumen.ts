export type VentaFila = { fecha: string; total: number | string; notas: string | null };
export type RenglonFila = { cantidad: number | string; subtotal: number | string; producto: string };

/** Agrupa las ventas de un mes por día y los renglones por producto. */
export function resumirMes(ventas: VentaFila[], renglones: RenglonFila[]) {
  const dias = new Map<string, { fecha: string; total: number; notas: string[] }>();
  for (const v of ventas) {
    // Puede haber varias ventas el mismo día (una por cajera)
    const dia = dias.get(v.fecha) ?? { fecha: v.fecha, total: 0, notas: [] };
    dia.total += Number(v.total);
    if (v.notas) dia.notas.push(v.notas);
    dias.set(v.fecha, dia);
  }

  const productos = new Map<string, { producto: string; cantidad: number; total: number }>();
  for (const r of renglones) {
    const p = productos.get(r.producto) ?? { producto: r.producto, cantidad: 0, total: 0 };
    p.cantidad += Number(r.cantidad);
    p.total += Number(r.subtotal);
    productos.set(r.producto, p);
  }

  const porDia = [...dias.values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
  return {
    totalMes: porDia.reduce((s, d) => s + d.total, 0),
    porDia,
    porProducto: [...productos.values()].sort((a, b) => b.total - a.total),
  };
}
