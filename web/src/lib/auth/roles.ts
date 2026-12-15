/**
 * Roles de la panadería y qué secciones puede abrir cada uno.
 * Esto controla menús y redirecciones; la protección real de los datos
 * está en la base de datos (RLS).
 */
export type Rol = "duena" | "mostrador" | "produccion";

export type Seccion =
  | "inicio"
  | "ventas"
  | "encargos"
  | "produccion"
  | "credito"
  | "compras"
  | "insumos";

export const NOMBRE_ROL: Record<Rol, string> = {
  duena: "Dueña",
  mostrador: "Mostrador",
  produccion: "Producción",
};

export const SECCIONES: Record<Seccion, { titulo: string; ruta: string }> = {
  inicio: { titulo: "Resumen", ruta: "/inicio" },
  ventas: { titulo: "Ventas", ruta: "/ventas" },
  encargos: { titulo: "Encargos", ruta: "/encargos" },
  produccion: { titulo: "Producción", ruta: "/produccion" },
  credito: { titulo: "Crédito", ruta: "/credito" },
  compras: { titulo: "Compras", ruta: "/compras" },
  insumos: { titulo: "Insumos", ruta: "/insumos" },
};

export const PERMISOS: Record<Rol, Seccion[]> = {
  duena: ["inicio", "ventas", "encargos", "produccion", "credito", "compras", "insumos"],
  mostrador: ["ventas", "encargos"],
  produccion: ["produccion", "insumos"],
};

/** Página a la que llega cada rol al iniciar sesión. */
export function paginaInicial(rol: Rol): string {
  return SECCIONES[PERMISOS[rol][0]].ruta;
}

export function puedeVer(rol: Rol, seccion: Seccion): boolean {
  return PERMISOS[rol].includes(seccion);
}

/** Acepta "Dueña", "duena", "MOSTRADOR"... y devuelve el rol o null. */
export function normalizarRol(valor: unknown): Rol | null {
  const limpio = String(valor ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();
  return limpio === "duena" || limpio === "mostrador" || limpio === "produccion" ? limpio : null;
}
