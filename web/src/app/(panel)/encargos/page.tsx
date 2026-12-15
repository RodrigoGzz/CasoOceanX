import { exigirSeccion } from "@/lib/auth/sesion";
import { createClient } from "@/lib/supabase/server";
import { hoyMonterrey, pesos, sumarDias } from "@/lib/fecha";
import { liquidarEncargo } from "./acciones";
import { FormularioEncargo } from "./formulario-encargo";

export default async function EncargosPage() {
  await exigirSeccion("encargos");
  const supabase = await createClient();
  const hoy = hoyMonterrey();
  const manana = sumarDias(hoy, 1);

  const { data: encargos, error } = await supabase
    .from("encargos")
    .select("id, nombre_cliente, telefono, fecha_entrega, descripcion, total, anticipo, saldo, estado_pago")
    .gte("fecha_entrega", hoy)
    .order("fecha_entrega")
    .order("id");
  if (error) throw new Error("No se pudieron cargar los encargos.");

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold text-stone-900">Encargos</h1>

      <FormularioEncargo hoy={hoy} />

      <h2 className="mt-2 font-semibold text-stone-900">Por entregar</h2>
      {encargos.length === 0 ? (
        <p className="text-stone-500">No hay encargos pendientes de entregar.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {encargos.map((e) => {
            const cuando = e.fecha_entrega === hoy ? "Hoy" : e.fecha_entrega === manana ? "Mañana" : null;
            return (
              <li
                key={e.id}
                className={`rounded-xl bg-white p-4 shadow-sm ${cuando ? "border-l-4 border-amber-800" : ""}`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-medium">
                    {cuando && <span className="text-amber-800">{cuando} · </span>}
                    {e.fecha_entrega}
                  </span>
                  <span className="text-sm text-stone-500">
                    {e.nombre_cliente}
                    {e.telefono && ` · ${e.telefono}`}
                  </span>
                </div>
                <p className="mt-1 text-stone-700">{e.descripcion}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-stone-600">
                    Total {pesos(e.total)} · Anticipo {pesos(e.anticipo)} ·{" "}
                    <span className={Number(e.saldo) > 0 ? "font-medium text-stone-900" : ""}>
                      {Number(e.saldo) > 0 ? `Falta ${pesos(e.saldo)}` : "Pagado"}
                    </span>
                  </span>
                  {Number(e.saldo) > 0 && (
                    <form action={liquidarEncargo.bind(null, e.id)}>
                      <button className="rounded-md px-3 py-1.5 text-amber-800 hover:bg-amber-50">
                        Marcar liquidado
                      </button>
                    </form>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
