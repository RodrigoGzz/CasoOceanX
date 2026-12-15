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

const formatoPesos = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export function pesos(monto: number | string | null): string {
  return formatoPesos.format(Number(monto ?? 0));
}
