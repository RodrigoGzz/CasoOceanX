"use client";

import { useActionState } from "react";
import { actualizarInsumo } from "./acciones";

const campo = "w-20 rounded-md border border-stone-300 px-2 py-1.5 text-sm tabular-nums";
// En pantalla grande la etiqueta es el encabezado de la columna; se deja para lectores de pantalla
const etiqueta = "flex flex-col gap-1 text-xs text-stone-500";
const texto = "sm:sr-only";

export function FormularioConteo({
  id,
  cantidad,
  minimo,
}: {
  id: number;
  cantidad: number | null;
  minimo: number | null;
}) {
  const [estado, accion, enviando] = useActionState(actualizarInsumo.bind(null, id), undefined);

  return (
    <form action={accion} className="flex flex-wrap items-end gap-2">
      <label className={etiqueta}>
        <span className={texto}>Hay</span>
        <input name="cantidad_aprox" type="number" inputMode="decimal" min="0" step="any" defaultValue={cantidad ?? ""} className={campo} />
      </label>
      <label className={etiqueta}>
        <span className={texto}>Pedir con</span>
        <input name="minimo_pedir" type="number" inputMode="decimal" min="0" step="any" defaultValue={minimo ?? ""} className={campo} />
      </label>
      <button
        type="submit"
        disabled={enviando}
        className="w-[88px] rounded-md px-3 py-1.5 text-sm text-amber-800 hover:bg-amber-50 disabled:opacity-60"
      >
        {enviando ? "Guardando…" : "Guardar"}
      </button>
      {estado?.error && (
        <p role="alert" className="basis-full text-sm text-red-700">
          {estado.error}
        </p>
      )}
    </form>
  );
}
