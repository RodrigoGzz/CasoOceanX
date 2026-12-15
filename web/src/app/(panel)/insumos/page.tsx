import { exigirSeccion } from "@/lib/auth/sesion";
import { createClient } from "@/lib/supabase/server";
import { FormularioConteo } from "./formulario-conteo";

type Insumo = {
  id: number;
  nombre: string;
  unidad: string;
  cantidad: number | null;
  minimo: number | null;
  proveedor: string | null;
  fecha_revision: string | null;
};

// Toca pedir cuando lo que hay llegó al mínimo (sin conteo o sin mínimo no se puede saber)
const porPedir = (i: Insumo) => i.cantidad !== null && i.minimo !== null && i.cantidad <= i.minimo;
const numero = (n: number) => n.toLocaleString("es-MX", { maximumFractionDigits: 2 });

export default async function InsumosPage() {
  await exigirSeccion("insumos");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("insumos")
    .select("id, nombre, unidad, cantidad_aprox, minimo_pedir, proveedor, fecha_revision")
    .order("nombre");
  if (error) throw new Error("No se pudieron cargar los insumos.");

  const insumos: Insumo[] = data
    .map((i) => ({
      ...i,
      cantidad: i.cantidad_aprox === null ? null : Number(i.cantidad_aprox),
      minimo: i.minimo_pedir === null ? null : Number(i.minimo_pedir),
    }))
    .sort((a, b) => Number(porPedir(b)) - Number(porPedir(a)));

  // Lista de compras agrupada por proveedor
  const lista = new Map<string, Insumo[]>();
  for (const i of insumos.filter(porPedir)) {
    const p = i.proveedor ?? "Sin proveedor";
    lista.set(p, [...(lista.get(p) ?? []), i]);
  }

  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-stone-900">Insumos</h1>

      <div role="status" className="rounded-xl bg-white p-5 shadow-sm">
        {lista.size === 0 ? (
          <p className="text-stone-600">No falta nada por pedir según el último conteo</p>
        ) : (
          <>
            <h2 className="flex items-center gap-2 font-semibold text-stone-900">
              <span className="size-2 rounded-full bg-red-700" aria-hidden />
              Lista para pedir
            </h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[...lista].map(([proveedor, items]) => (
                <div key={proveedor}>
                  <p className="text-sm text-stone-500">{proveedor}</p>
                  <ul className="mt-1 flex flex-col gap-1">
                    {items.map((i) => (
                      <li key={i.id} className="flex justify-between gap-3">
                        <span className="text-stone-900">{i.nombre}</span>
                        <span className="text-sm text-stone-500 tabular-nums">
                          hay {numero(i.cantidad!)} · se pide con {numero(i.minimo!)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="rounded-xl bg-white shadow-sm">
        <div className="hidden grid-cols-[minmax(0,1fr)_auto] gap-4 border-b border-stone-100 px-5 py-3 text-sm text-stone-500 sm:grid">
          <span>Insumo y nivel</span>
          <span className="flex gap-2">
            <span className="w-20">Hay</span>
            <span className="w-20">Pedir con</span>
            <span className="w-[88px]" />
          </span>
        </div>

        <ul className="divide-y divide-stone-100">
          {insumos.map((i) => (
            <li key={i.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
              <div className="flex flex-col gap-2">
                <p>
                  <span className="font-medium text-stone-900">{i.nombre}</span>
                  <span className="text-stone-500"> · {i.unidad}</span>
                </p>
                <Nivel insumo={i} />
                <p className="text-xs text-stone-500">
                  {porPedir(i) && <span className="text-red-700">Toca pedir · </span>}
                  {i.proveedor ?? "Sin proveedor"}
                  {i.fecha_revision && ` · contado el ${i.fecha_revision}`}
                </p>
              </div>
              <FormularioConteo id={i.id} cantidad={i.cantidad} minimo={i.minimo} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/**
 * Qué tan lleno está: la barra va de 0 a 3 veces el mínimo y la raya marca el mínimo,
 * como la línea de llenado de una cubeta.
 */
function Nivel({ insumo: i }: { insumo: Insumo }) {
  if (i.cantidad === null) return <p className="text-sm text-stone-500">Sin conteo</p>;
  if (i.minimo === null || i.minimo <= 0) return <p className="text-sm text-stone-500">Sin mínimo para pedir</p>;

  const lleno = Math.min(i.cantidad / (i.minimo * 3), 1) * 100;
  const bajo = porPedir(i);

  return (
    <div
      role="meter"
      aria-label={`Nivel de ${i.nombre}`}
      aria-valuemin={0}
      aria-valuemax={i.minimo * 3}
      aria-valuenow={i.cantidad}
      aria-valuetext={`Hay ${numero(i.cantidad)}, se pide con ${numero(i.minimo)}`}
      className="relative h-2 max-w-sm rounded-full bg-stone-100"
    >
      <div
        className={`h-full rounded-full ${bajo ? "bg-red-700" : "bg-stone-400"}`}
        style={{ width: `${Math.max(lleno, 2)}%` }}
      />
      {/* La raya del mínimo */}
      <div className="absolute -top-1 left-1/3 h-4 w-0.5 rounded-full bg-stone-900" aria-hidden />
    </div>
  );
}
