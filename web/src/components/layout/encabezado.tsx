import Link from "next/link";
import { cerrarSesion } from "@/lib/auth/acciones";
import { NOMBRE_ROL, PERMISOS, SECCIONES } from "@/lib/auth/roles";
import type { UsuarioActual } from "@/lib/auth/sesion";

/** Barra superior: solo muestra las secciones que el rol puede abrir. */
export function Encabezado({ usuario }: { usuario: UsuarioActual }) {
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <span className="font-semibold text-amber-900">La Espiga Dorada</span>

        <nav className="flex flex-wrap gap-1 text-sm">
          {PERMISOS[usuario.rol].map((s) => (
            <Link
              key={s}
              href={SECCIONES[s].ruta}
              className="rounded-md px-3 py-1.5 text-stone-700 hover:bg-stone-100"
            >
              {SECCIONES[s].titulo}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3 text-sm">
          <span className="text-stone-600">
            {usuario.nombre} · {NOMBRE_ROL[usuario.rol]}
          </span>
          <form action={cerrarSesion}>
            <button className="rounded-md border border-stone-300 px-3 py-1.5 text-stone-700 hover:bg-stone-100">
              Salir
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
