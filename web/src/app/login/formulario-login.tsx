"use client";

import { useActionState } from "react";
import { iniciarSesion } from "@/lib/auth/acciones";

export function FormularioLogin() {
  const [estado, accion, enviando] = useActionState(iniciarSesion, undefined);

  return (
    <form action={accion} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm font-medium text-stone-700">
        Correo
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={estado?.email}
          className="rounded-md border border-stone-300 px-3 py-2 text-base font-normal focus:border-amber-700 focus:outline-none"
        />
      </label>

      <label className="flex flex-col gap-1 text-sm font-medium text-stone-700">
        Contraseña
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="rounded-md border border-stone-300 px-3 py-2 text-base font-normal focus:border-amber-700 focus:outline-none"
        />
      </label>

      {estado?.error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {estado.error}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="rounded-md bg-amber-800 px-4 py-2 font-medium text-white hover:bg-amber-900 disabled:opacity-60"
      >
        {enviando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
