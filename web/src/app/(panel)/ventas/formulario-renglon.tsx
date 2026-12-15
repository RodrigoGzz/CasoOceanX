"use client";

import { useActionState } from "react";
import { agregarRenglon } from "./acciones";

type Producto = { id: number; Nombre: string; precio_uni: number };

export function FormularioRenglon({ productos }: { productos: Producto[] }) {
  const [estado, accion, enviando] = useActionState(agregarRenglon, undefined);

  return (
    <form action={accion} className="flex flex-col gap-3 rounded-xl bg-white p-4 shadow-sm sm:flex-row sm:items-end">
      <label className="flex flex-1 flex-col gap-1 text-sm font-medium text-stone-700">
        Producto
        <select
          name="producto_id"
          required
          defaultValue=""
          className="rounded-md border border-stone-300 px-3 py-2.5 text-base font-normal"
        >
          <option value="" disabled>
            Elige…
          </option>
          {productos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.Nombre} · ${Number(p.precio_uni)}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm font-medium text-stone-700 sm:w-28">
        Cantidad
        <input
          name="cantidad"
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          required
          className="rounded-md border border-stone-300 px-3 py-2.5 text-base font-normal"
        />
      </label>

      <button
        type="submit"
        disabled={enviando}
        className="rounded-md bg-amber-800 px-5 py-2.5 font-medium text-white hover:bg-amber-900 disabled:opacity-60"
      >
        {enviando ? "Guardando…" : "Agregar"}
      </button>

      {estado?.error && (
        <p role="alert" className="text-sm text-red-700 sm:basis-full">
          {estado.error}
        </p>
      )}
    </form>
  );
}
