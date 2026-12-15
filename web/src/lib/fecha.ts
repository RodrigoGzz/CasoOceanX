/** "Hoy" en Monterrey como YYYY-MM-DD (el servidor de Vercel corre en UTC). */
export function hoyMonterrey(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Monterrey" });
}

/** Suma días a una fecha YYYY-MM-DD (al mediodía UTC para no brincar de día). */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Mes a mostrar (YYYY-MM): el pedido en la URL; si no, el actual; si no tiene datos, el último con datos. */
export function elegirMes(meses: string[], pedido: unknown, hoy: string): string {
  const actual = hoy.slice(0, 7);
  if (typeof pedido === "string" && meses.includes(pedido)) return pedido;
  if (meses.includes(actual)) return actual;
  return meses.at(-1) ?? actual;
}

const formatoPesos = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export function pesos(monto: number | string | null): string {
  return formatoPesos.format(Number(monto ?? 0));
}
