import Link from "next/link";
import { exigirSeccion } from "@/lib/auth/sesion";
import { createClient } from "@/lib/supabase/server";
import { hoyMonterrey, pesos } from "@/lib/fecha";
import { resumirMes } from "@/lib/resumen";

export default async function InicioPage({ searchParams }: PageProps<"/inicio">) {
  await exigirSeccion("inicio");
  const supabase = await createClient();
  const hoy = hoyMonterrey();

  // shortcut: trae todas las ventas (una fila por día y cajera); PostgREST corta en 1000 filas,
  // alcanza ~1.5 años con 2 cajeras. Cuando crezca, mover el resumen a una vista SQL.
  const { data: ventas, error } = await supabase.from("ventas").select("fecha, total, notas").order("fecha");
  if (error) throw new Error("No se pudieron cargar las ventas.");

  const meses = [...new Set(ventas.map((v) => v.fecha.slice(0, 7)))];
  const pedido = (await searchParams).mes;
  // Mes pedido en la URL; si no, el actual; si no tiene ventas, el último con ventas
  const mes =
    typeof pedido === "string" && meses.includes(pedido)
      ? pedido
      : meses.includes(hoy.slice(0, 7))
        ? hoy.slice(0, 7)
        : (meses.at(-1) ?? hoy.slice(0, 7));

  const [anio, m] = mes.split("-").map(Number);
  const inicioSiguiente = new Date(Date.UTC(anio, m, 1)).toISOString().slice(0, 10);

  const { data: renglones, error: errorRenglones } = await supabase
    .from("detalle_ventas_mostrador")
    .select("cantidad, subtotal, productos(Nombre), ventas!inner(fecha)")
    .gte("ventas.fecha", `${mes}-01`)
    .lt("ventas.fecha", inicioSiguiente);
  if (errorRenglones) throw new Error("No se pudo cargar el detalle de ventas.");

  const resumen = resumirMes(
    ventas.filter((v) => v.fecha.startsWith(mes)),
    renglones.map((r) => ({
      cantidad: r.cantidad,
      subtotal: r.subtotal,
      producto: (r.productos as unknown as { Nombre: string } | null)?.Nombre ?? "—",
    })),
  );
  const totalHoy = ventas.filter((v) => v.fecha === hoy).reduce((s, v) => s + Number(v.total), 0);
  const nombreMes = new Date(Date.UTC(anio, m - 1, 15)).toLocaleDateString("es-MX", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-stone-900">Ventas de mostrador</h1>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="text-sm text-stone-500">Hoy</p>
          <p className="text-2xl font-semibold">{pesos(totalHoy)}</p>
        </div>
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="text-sm capitalize text-stone-500">{nombreMes}</p>
          <p className="text-2xl font-semibold">{pesos(resumen.totalMes)}</p>
        </div>
      </div>

      {meses.length > 1 && (
        <nav className="flex flex-wrap gap-2 text-sm" aria-label="Meses">
          {meses.map((x) => (
            <Link
              key={x}
              href={`/inicio?mes=${x}`}
              aria-current={x === mes ? "page" : undefined}
              className={`rounded-md px-3 py-1.5 ${x === mes ? "bg-amber-800 text-white" : "bg-white text-stone-700"}`}
            >
              {x}
            </Link>
          ))}
        </nav>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl bg-white shadow-sm">
          <h2 className="border-b border-stone-100 px-4 py-3 font-semibold">Qué se vendió más</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-stone-500">
              <tr>
                <th className="px-4 py-2 font-normal">Producto</th>
                <th className="px-4 py-2 text-right font-normal">Piezas</th>
                <th className="px-4 py-2 text-right font-normal">Dinero</th>
              </tr>
            </thead>
            <tbody>
              {resumen.porProducto.map((p) => (
                <tr key={p.producto} className="border-t border-stone-100">
                  <td className="px-4 py-2">{p.producto}</td>
                  <td className="px-4 py-2 text-right">{p.cantidad}</td>
                  <td className="px-4 py-2 text-right">{pesos(p.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-xl bg-white shadow-sm">
          <h2 className="border-b border-stone-100 px-4 py-3 font-semibold">Por día</h2>
          <table className="w-full text-sm">
            <tbody>
              {resumen.porDia.map((d) => (
                <tr key={d.fecha} className="border-t border-stone-100 first:border-t-0">
                  <td className="px-4 py-2">
                    {d.fecha}
                    {d.notas.length > 0 && (
                      <span className="block text-xs text-amber-800">{d.notas.join("; ")}</span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right">{pesos(d.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
