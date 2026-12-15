import { exigirSeccion } from "@/lib/auth/sesion";

export default async function Page() {
  const usuario = await exigirSeccion("inicio");

  return (
    <section>
      <h1 className="text-2xl font-semibold text-stone-900">Resumen</h1>
      <p className="mt-2 text-stone-600">Hola, {usuario.nombre}. Esta sección está en construcción.</p>
    </section>
  );
}
