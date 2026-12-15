/** "Hoy" en Monterrey como YYYY-MM-DD (el servidor de Vercel corre en UTC). */
export function hoyMonterrey(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Monterrey" });
}

const formatoPesos = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export function pesos(monto: number | string | null): string {
  return formatoPesos.format(Number(monto ?? 0));
}
