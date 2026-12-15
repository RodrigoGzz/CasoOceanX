import { redirect } from "next/navigation";
import { haySesion, obtenerUsuarioActual } from "@/lib/auth/sesion";
import { paginaInicial } from "@/lib/auth/roles";
import { cerrarSesion } from "@/lib/auth/acciones";
import { FormularioLogin } from "./formulario-login";

export const metadata = { title: "Entrar · La Espiga Dorada" };

export default async function LoginPage() {
  // Si ya entró y tiene rol, no tiene nada que hacer aquí
  const usuario = await obtenerUsuarioActual();
  if (usuario) redirect(paginaInicial(usuario.rol));

  // Sesión válida pero la cuenta no está ligada a la tabla usuarios
  const sinRol = await haySesion();

  return (
    <main className="flex flex-1 items-center justify-center bg-stone-100 px-4">
      <div className="w-full max-w-sm rounded-xl bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-stone-900">La Espiga Dorada</h1>
        <p className="mb-6 text-sm text-stone-500">Entra con tu correo y contraseña</p>

        {sinRol ? (
          <div className="flex flex-col gap-4">
            <p role="alert" className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Tu cuenta todavía no tiene un rol asignado. Pídele a Carmen que te dé acceso.
            </p>
            <form action={cerrarSesion}>
              <button className="w-full rounded-md border border-stone-300 px-4 py-2 text-stone-700">
                Salir
              </button>
            </form>
          </div>
        ) : (
          <FormularioLogin />
        )}
      </div>
    </main>
  );
}
