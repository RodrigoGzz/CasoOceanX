import { redirect } from "next/navigation";
import { obtenerUsuarioActual } from "@/lib/auth/sesion";
import { Encabezado } from "@/components/layout/encabezado";

/**
 * Marco común de todas las secciones. Ojo: el layout NO protege por rol
 * (Next no lo vuelve a ejecutar en cada navegación); cada page.tsx llama a
 * exigirSeccion() y la base de datos aplica RLS.
 */
export default async function PanelLayout({ children }: LayoutProps<"/">) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) redirect("/login");

  return (
    <>
      <Encabezado usuario={usuario} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
