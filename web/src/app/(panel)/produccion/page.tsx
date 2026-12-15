import { exigirSeccion } from "@/lib/auth/sesion";
import { createClient } from "@/lib/supabase/server";
import { hoyMonterrey, sumarDias } from "@/lib/fecha";

export default async function ProduccionPage() {
  await exigirSeccion("produccion");
  const supabase = await createClient();
  const hoy = hoyMonterrey();
  const manana = sumarDias(hoy, 1);

  // Sin montos: Toño solo necesita qué hacer y para quién
  const { data: encargos, error } = await supabase
    .from("encargos")
    .select("id, fecha_entrega, nombre_cliente, descripcion")
    .in("fecha_entrega", [hoy, manana])
    .order("id");
  if (error) throw new Error("No se pudieron cargar los encargos.");

  const dias = [
    { titulo: "Sale mañana", fecha: manana },
    { titulo: "Sale hoy", fecha: hoy },
  ];

  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-stone-900">Producción</h1>

      {dias.map(({ titulo, fecha }) => {
        const lista = encargos.filter((e) => e.fecha_entrega === fecha);
        return (
          <div key={fecha} className="rounded-xl bg-white shadow-sm">
            <h2 className="flex justify-between border-b border-stone-100 px-4 py-3 font-semibold">
              {titulo}
              <span className="font-normal text-stone-500">{fecha}</span>
            </h2>
            {lista.length === 0 ? (
              <p className="px-4 py-3 text-stone-500">Sin encargos.</p>
            ) : (
              <ul className="divide-y divide-stone-100">
                {lista.map((e) => (
                  <li key={e.id} className="px-4 py-3">
                    <p className="text-stone-900">{e.descripcion}</p>
                    <p className="text-sm text-stone-500">{e.nombre_cliente}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}
