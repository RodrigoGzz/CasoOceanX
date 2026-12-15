import { exigirSeccion } from "@/lib/auth/sesion";
import { createClient } from "@/lib/supabase/server";
import { hoyMonterrey, pesos } from "@/lib/fecha";
import { FormularioEntrega, FormularioPago } from "./formularios";

export default async function CreditoPage() {
  await exigirSeccion("credito");
  const supabase = await createClient();
  const hoy = hoyMonterrey();

  const [saldos, entregas] = await Promise.all([
    supabase.from("saldos_clientes").select("*"),
    supabase
      .from("entregas_con_saldo")
      .select("id, cliente_mayorista_id, fecha_entrega, descripcion, monto, pagado, pendiente, fecha_cobro, vencida")
      .gt("pendiente", 0)
      .order("fecha_cobro"),
  ]);
  if (saldos.error || entregas.error) throw new Error("No se pudo cargar el crédito.");

  // Primero quien tiene algo vencido, luego quien debe más
  const clientes = [...saldos.data].sort(
    (a, b) => Number(b.saldo_vencido) - Number(a.saldo_vencido) || Number(b.saldo) - Number(a.saldo),
  );
  const totalSaldo = clientes.reduce((s, c) => s + Number(c.saldo), 0);
  const totalVencido = clientes.reduce((s, c) => s + Number(c.saldo_vencido), 0);

  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-stone-900">Crédito</h1>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="text-sm text-stone-500">Por cobrar</p>
          <p className="text-2xl font-semibold tabular-nums">{pesos(totalSaldo)}</p>
        </div>
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="text-sm text-stone-500">Vencido</p>
          <p className={`text-2xl font-semibold tabular-nums ${totalVencido > 0 ? "text-red-700" : ""}`}>
            {pesos(totalVencido)}
          </p>
        </div>
      </div>

      <ul className="flex flex-col gap-3">
        {clientes.map((c) => {
          const suyas = entregas.data.filter((e) => e.cliente_mayorista_id === c.cliente_mayorista_id);
          return (
            <li key={c.cliente_mayorista_id} className="rounded-xl bg-white shadow-sm">
              <details>
                <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2 px-4 py-3">
                  <span className="font-medium">{c.nombre}</span>
                  <span className="flex flex-wrap items-baseline gap-3 text-sm">
                    {Number(c.saldo_vencido) > 0 && (
                      <span className="text-red-700 tabular-nums">Vencido {pesos(c.saldo_vencido)}</span>
                    )}
                    {c.proximo_cobro && <span className="text-stone-500">Cobrar desde {c.proximo_cobro}</span>}
                    <span className="text-base font-semibold tabular-nums">{pesos(c.saldo)}</span>
                  </span>
                </summary>

                {suyas.length === 0 ? (
                  <p className="border-t border-stone-100 px-4 py-3 text-sm text-stone-500">No debe nada.</p>
                ) : (
                  <ul className="divide-y divide-stone-100 border-t border-stone-100">
                    {suyas.map((e) => (
                      <li key={e.id} className="flex flex-col gap-2 px-4 py-3">
                        <div className="flex flex-wrap justify-between gap-2 text-sm">
                          <span>
                            {e.fecha_entrega} · {e.descripcion}
                          </span>
                          <span className="tabular-nums text-stone-600">
                            {pesos(e.monto)}
                            {Number(e.pagado) > 0 && ` · pagado ${pesos(e.pagado)}`} ·{" "}
                            <span className="font-medium text-stone-900">falta {pesos(e.pendiente)}</span>
                          </span>
                        </div>
                        <p className={`text-xs ${e.vencida ? "text-red-700" : "text-stone-500"}`}>
                          {e.vencida ? "Vencida desde" : "Cobrar el"} {e.fecha_cobro}
                        </p>
                        <FormularioPago entregaId={e.id} pendiente={Number(e.pendiente)} />
                      </li>
                    ))}
                  </ul>
                )}
              </details>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-col gap-3">
        <h2 className="font-semibold text-stone-900">Registrar entrega a crédito</h2>
        <FormularioEntrega
          clientes={clientes.map((c) => ({ id: c.cliente_mayorista_id, nombre: c.nombre }))}
          hoy={hoy}
        />
      </div>
    </section>
  );
}
