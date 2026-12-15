import { redirect } from "next/navigation";
import { obtenerUsuarioActual } from "@/lib/auth/sesion";
import { paginaInicial } from "@/lib/auth/roles";

/** "/" no tiene contenido: manda a cada quien a su página según su rol. */
export default async function Home() {
  const usuario = await obtenerUsuarioActual();
  redirect(usuario ? paginaInicial(usuario.rol) : "/login");
}
