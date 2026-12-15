import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { normalizarRol, paginaInicial, puedeVer, type Rol, type Seccion } from "./roles";

export type UsuarioActual = {
  id: number; // id en la tabla usuarios (para usuario_id en ventas/encargos)
  authId: string; // id en Supabase Auth
  nombre: string;
  email: string | null;
  rol: Rol;
};

/**
 * Quién inició sesión y con qué rol. Devuelve null si no hay sesión o si la
 * cuenta no está ligada a un registro de la tabla usuarios con un rol válido.
 * `cache` evita repetir la consulta varias veces en la misma petición.
 */
export const obtenerUsuarioActual = cache(async (): Promise<UsuarioActual | null> => {
  const supabase = await createClient();

  const { data: auth } = await supabase.auth.getClaims();
  const authId = auth?.claims?.sub;
  if (!authId) return null;

  const { data: fila } = await supabase
    .from("usuarios")
    .select("id, Nombre, Email, Rol")
    .eq("auth_id", authId)
    .maybeSingle();

  const rol = normalizarRol(fila?.Rol);
  if (!fila || !rol) return null;

  return { id: fila.id, authId, nombre: fila.Nombre ?? "", email: fila.Email, rol };
});

/** ¿Hay sesión en Supabase Auth, aunque no tenga rol? (para el mensaje del login) */
export async function haySesion(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return Boolean(data?.claims?.sub);
}

/**
 * Úsalo al inicio de cada página protegida:
 *   const usuario = await exigirSeccion("ventas");
 * Sin sesión -> /login. Con sesión pero sin permiso -> a su página de inicio.
 */
export async function exigirSeccion(seccion: Seccion): Promise<UsuarioActual> {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) redirect("/login");
  if (!puedeVer(usuario.rol, seccion)) redirect(paginaInicial(usuario.rol));
  return usuario;
}
