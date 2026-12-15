"use client";

import { useActionState } from "react";
import { crearEncargo } from "./acciones";

const campo = "rounded-md border border-stone-300 px-3 py-2.5 text-base font-normal";
const etiqueta = "flex flex-col gap-1 text-sm font-medium text-stone-700";

export function FormularioEncargo({ hoy }: { hoy: string }) {
  const [estado, accion, enviando] = useActionState(crearEncargo, undefined);
  const v = estado?.valores;

  return (
    <form action={accion} className="grid gap-3 rounded-xl bg-white p-4 shadow-sm sm:grid-cols-2">
      <label className={etiqueta}>
        Cliente
        <input name="nombre_cliente" required defaultValue={v?.nombre_cliente} className={campo} />
      </label>
      <label className={etiqueta}>
        Teléfono
        <input name="telefono" type="tel" inputMode="numeric" defaultValue={v?.telefono} className={campo} />
      </label>
      <label className={`${etiqueta} sm:col-span-2`}>
        Qué pidió
        <textarea name="descripcion" required rows={2} defaultValue={v?.descripcion} className={campo} />
      </label>
      <label className={etiqueta}>
        Fecha de entrega
        <input name="fecha_entrega" type="date" required min={hoy} defaultValue={v?.fecha_entrega} className={campo} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className={etiqueta}>
          Total
          <input name="total" type="number" inputMode="decimal" min="0" step="any" required defaultValue={v?.total} className={campo} />
        </label>
        <label className={etiqueta}>
          Anticipo
          <input name="anticipo" type="number" inputMode="decimal" min="0" step="any" defaultValue={v?.anticipo ?? "0"} className={campo} />
        </label>
      </div>

      {estado?.error && (
        <p role="alert" className="text-sm text-red-700 sm:col-span-2">
          {estado.error}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="rounded-md bg-amber-800 px-5 py-2.5 font-medium text-white hover:bg-amber-900 disabled:opacity-60 sm:col-span-2 sm:justify-self-end"
      >
        {enviando ? "Guardando…" : "Registrar encargo"}
      </button>
    </form>
  );
}
