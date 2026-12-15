"use client";

import { useActionState } from "react";
import { registrarEntrega, registrarPago } from "./acciones";

const campo = "rounded-md border border-stone-300 px-3 py-2.5 text-base font-normal";
const etiqueta = "flex flex-col gap-1 text-sm font-medium text-stone-700";
const boton =
  "rounded-md bg-amber-800 px-5 py-2.5 font-medium text-white hover:bg-amber-900 disabled:opacity-60";

export function FormularioEntrega({ clientes, hoy }: { clientes: { id: number; nombre: string }[]; hoy: string }) {
  const [estado, accion, enviando] = useActionState(registrarEntrega, undefined);
  const v = estado?.valores;

  return (
    <form action={accion} className="grid gap-3 rounded-xl bg-white p-4 shadow-sm sm:grid-cols-4">
      <label className={`${etiqueta} sm:col-span-2`}>
        Cliente
        <select name="cliente_mayorista_id" required defaultValue={v?.cliente_mayorista_id ?? ""} className={campo}>
          <option value="" disabled>
            Elige…
          </option>
          {clientes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </label>
      <label className={etiqueta}>
        Fecha
        <input name="fecha_entrega" type="date" required max={hoy} defaultValue={v?.fecha_entrega ?? hoy} className={campo} />
      </label>
      <label className={etiqueta}>
        Monto
        <input name="monto" type="number" inputMode="decimal" min="0" step="any" required defaultValue={v?.monto} className={campo} />
      </label>
      <label className={`${etiqueta} sm:col-span-3`}>
        Qué se llevó
        <input name="descripcion" required defaultValue={v?.descripcion} className={campo} />
      </label>
      <button type="submit" disabled={enviando} className={`${boton} self-end`}>
        {enviando ? "Guardando…" : "Registrar entrega"}
      </button>
      {estado?.error && (
        <p role="alert" className="text-sm text-red-700 sm:col-span-4">
          {estado.error}
        </p>
      )}
    </form>
  );
}

export function FormularioPago({ entregaId, pendiente }: { entregaId: number; pendiente: number }) {
  const [estado, accion, enviando] = useActionState(registrarPago.bind(null, entregaId), undefined);

  return (
    <form action={accion} className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-xs text-stone-500">
        Monto
        <input
          name="monto"
          type="number"
          inputMode="decimal"
          min="0"
          max={pendiente}
          step="any"
          required
          defaultValue={pendiente}
          className="w-28 rounded-md border border-stone-300 px-2 py-1.5 text-sm"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-stone-500">
        Cómo pagó
        <select name="metodo" defaultValue="efectivo" className="rounded-md border border-stone-300 px-2 py-1.5 text-sm">
          <option value="efectivo">Efectivo</option>
          <option value="transferencia">Transferencia</option>
        </select>
      </label>
      <button
        type="submit"
        disabled={enviando}
        className="rounded-md px-3 py-1.5 text-sm text-amber-800 hover:bg-amber-50 disabled:opacity-60"
      >
        {enviando ? "Guardando…" : "Registrar pago"}
      </button>
      {estado?.error && (
        <p role="alert" className="basis-full text-sm text-red-700">
          {estado.error}
        </p>
      )}
    </form>
  );
}
