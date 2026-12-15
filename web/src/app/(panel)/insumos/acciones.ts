"use server";

import { revalidatePath } from "next/cache";
import { exigirSeccion } from "@/lib/auth/sesion";
import { createClient } from "@/lib/supabase/server";
import { hoyMonterrey } from "@/lib/fecha";

export type EstadoInsumo = { error?: string } | undefined;

/** Conteo de bodega: guarda cantidad y mínimo, y marca la fecha de revisión. */
export async function actualizarInsumo(id: number, _previo: EstadoInsumo, formData: FormData): Promise<EstadoInsumo> {
  await exigirSeccion("insumos");
  // Vacío = no se sabe (null); si no, número mayor o igual a 0
  const leer = (campo: string) => {
    const texto = String(formData.get(campo) ?? "").trim();
    return texto === "" ? null : Number(texto);
  };
  const cantidad = leer("cantidad_aprox");
  const minimo = leer("minimo_pedir");
  if ([cantidad, minimo].some((n) => n !== null && !(n >= 0))) {
    return { error: "Usa números de 0 en adelante." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("insumos")
    .update({ cantidad_aprox: cantidad, minimo_pedir: minimo, fecha_revision: hoyMonterrey() })
    .eq("id", id);
  if (error) return { error: "No se pudo guardar. Intenta de nuevo." };

  revalidatePath("/insumos");
  return {};
}
