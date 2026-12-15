import Link from "next/link";
import { exigirSeccion } from "@/lib/auth/sesion";
import { createClient } from "@/lib/supabase/server";
import { elegirMes, hoyMonterrey, pesos } from "@/lib/fecha";

// Cómo se ve cada valor de la columna Factura
const FACTURA: Record<string, { texto: string; color: string }> = {
  si: { texto: "Con factura", color: "text-stone-500" },
  no: { texto: "Sin factura", color: "text-red-700" },
  pendiente: { texto: "Pedir factura", color: "text-amber-800" },
};
const SIN_DATO = { texto: "Sin dato", color: "text-stone-500" };

export default async function ComprasPage({ searchParams }: PageProps<"/compras">) {
  await exigirSeccion("compras");
  const supabase = await createClient();

  // shortcut: trae todas las compras (~40 al mes); PostgREST corta en 1000 filas (~2 años).
  // Cuando crezca, filtrar por mes en la consulta.
  const { data: compras, error } = await supabase
    .from("compras")
    .select("id, fecha, lugar, total, detalle, Factura")
    .order("fecha", { ascending: false })
    .order("id");
  if (error) throw new Error("No se pudieron cargar las compras.");

  const meses = [...new Set(compras.map((c) => c.fecha.slice(0, 7)))].sort();
  const mes = elegirMes(meses, (await searchParams).mes, hoyMonterrey());
  const delMes = compras.filter((c) => c.fecha.startsWith(mes));

  const total = delMes.reduce((s, c) => s + Number(c.total), 0);
  const sinFactura = delMes.filter((c) => c.Factura !== "si");
  const totalSinFactura = sinFactura.reduce((s, c) => s + Number(c.total), 0);

  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-stone-900">Compras</h1>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="text-sm text-stone-500">Gastado en {mes}</p>
          <p className="text-2xl font-semibold tabular-nums">{pesos(total)}</p>
          <p className="text-sm text-stone-500">{delMes.length} tickets</p>
        </div>
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="text-sm text-stone-500">Falta factura</p>
          <p className="text-2xl font-semibold tabular-nums">{pesos(totalSinFactura)}</p>
          <p className="text-sm text-stone-500">{sinFactura.length} tickets sin factura o por pedir</p>
        </div>
      </div>

      {meses.length > 1 && (
        <nav className="flex flex-wrap gap-2 text-sm" aria-label="Meses">
          {meses.map((x) => (
            <Link
              key={x}
              href={`/compras?mes=${x}`}
              aria-current={x === mes ? "page" : undefined}
              className={`rounded-md px-3 py-1.5 ${x === mes ? "bg-amber-800 text-white" : "bg-white text-stone-700"}`}
            >
              {x}
            </Link>
          ))}
        </nav>
      )}

      <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="text-left text-stone-500">
            <tr>
              <th className="px-4 py-3 font-normal">Fecha</th>
              <th className="px-4 py-3 font-normal">Dónde</th>
              <th className="px-4 py-3 font-normal">Qué se compró</th>
              <th className="px-4 py-3 text-right font-normal">Total</th>
              <th className="px-4 py-3 font-normal">Factura</th>
            </tr>
          </thead>
          <tbody>
            {delMes.map((c) => {
              const f = (c.Factura && FACTURA[c.Factura]) || SIN_DATO;
              return (
                <tr key={c.id} className="border-t border-stone-100">
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums">{c.fecha}</td>
                  <td className="px-4 py-3">{c.lugar}</td>
                  <td className="px-4 py-3 text-stone-600">{c.detalle}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{pesos(c.total)}</td>
                  <td className={`px-4 py-3 whitespace-nowrap ${f.color}`}>{f.texto}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
