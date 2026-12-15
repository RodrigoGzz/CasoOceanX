import { exigirSeccion } from "@/lib/auth/sesion";
import { createClient } from "@/lib/supabase/server";
import { hoyMonterrey, pesos } from "@/lib/fecha";
import { quitarRenglon } from "./acciones";
import { FormularioRenglon } from "./formulario-renglon";

export default async function VentasPage() {
  const usuario = await exigirSeccion("ventas");
  const supabase = await createClient();
  const hoy = hoyMonterrey();

  const [productos, renglones] = await Promise.all([
    supabase.from("productos").select("id, Nombre, precio_uni").eq("activo", true).order("Nombre"),
    supabase
      .from("detalle_ventas_mostrador")
      .select("id, cantidad, precio_uni, subtotal, productos(Nombre), ventas!inner(usuario_id, fecha)")
      .eq("ventas.usuario_id", usuario.id)
      .eq("ventas.fecha", hoy)
      .order("id", { ascending: false }),
  ]);
  if (productos.error || renglones.error) throw new Error("No se pudieron cargar las ventas.");

  const total = renglones.data.reduce((suma, r) => suma + Number(r.subtotal), 0);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold text-stone-900">Mi venta de hoy</h1>
        <span className="text-sm text-stone-500">{hoy}</span>
      </div>

      <FormularioRenglon productos={productos.data} />

      <div className="rounded-xl bg-white shadow-sm">
        {renglones.data.length === 0 ? (
          <p className="p-4 text-stone-500">Todavía no has registrado ventas hoy.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {renglones.data.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span>
                  <span className="font-medium">{Number(r.cantidad)} × </span>
                  {/* productos(Nombre) es una relación muchos-a-uno: llega como objeto */}
                  {(r.productos as unknown as { Nombre: string } | null)?.Nombre}
                  <span className="text-sm text-stone-500"> a {pesos(r.precio_uni)}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-medium">{pesos(r.subtotal)}</span>
                  <form action={quitarRenglon.bind(null, r.id)}>
                    <button
                      className="rounded-md px-2 py-1 text-sm text-red-700 hover:bg-red-50"
                    >
                      Quitar
                    </button>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex justify-between border-t border-stone-200 px-4 py-3 text-lg font-semibold">
          <span>Total</span>
          <span>{pesos(total)}</span>
        </div>
      </div>
    </section>
  );
}
