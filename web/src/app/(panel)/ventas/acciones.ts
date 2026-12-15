"use server";

import { revalidatePath } from "next/cache";
import { exigirSeccion } from "@/lib/auth/sesion";
import { createClient } from "@/lib/supabase/server";
import { hoyMonterrey } from "@/lib/fecha";

export type EstadoRenglon = { error?: string } | undefined;

/** Agrega un producto a la venta de hoy de quien captura (la crea si no existe). */
export async function agregarRenglon(_previo: EstadoRenglon, formData: FormData): Promise<EstadoRenglon> {
  const usuario = await exigirSeccion("ventas");
  const productoId = Number(formData.get("producto_id"));
  const cantidad = Number(formData.get("cantidad"));

  if (!Number.isInteger(productoId) || !(cantidad > 0) || cantidad > 10000) {
    return { error: "Elige un producto y una cantidad mayor a 0." };
  }

  const supabase = await createClient();

  // El precio sale del catálogo, nunca del navegador
  const { data: producto } = await supabase
    .from("productos")
    .select("precio_uni")
    .eq("id", productoId)
    .eq("activo", true)
    .maybeSingle();
  if (!producto) return { error: "Ese producto no está en el catálogo." };

  const hoy = hoyMonterrey();
  let { data: venta } = await supabase
    .from("ventas")
    .select("id")
    .eq("usuario_id", usuario.id)
    .eq("fecha", hoy)
    .order("id")
    .limit(1)
    .maybeSingle();

  if (!venta) {
    const { data, error } = await supabase
      .from("ventas")
      .insert({ fecha: hoy, usuario_id: usuario.id })
      .select("id")
      .single();
    if (error) return { error: "No se pudo guardar. Intenta de nuevo." };
    venta = data;
  }

  // El total de la venta lo recalcula un trigger en la base de datos
  const { error } = await supabase.from("detalle_ventas_mostrador").insert({
    venta_id: venta.id,
    producto_id: productoId,
    cantidad,
    precio_uni: producto.precio_uni,
  });
  if (error) return { error: "No se pudo guardar. Intenta de nuevo." };

  revalidatePath("/ventas");
  return {};
}

/** Quita un renglón. RLS solo deja borrar los de la venta propia de hoy. */
export async function quitarRenglon(id: number) {
  await exigirSeccion("ventas");
  const supabase = await createClient();
  await supabase.from("detalle_ventas_mostrador").delete().eq("id", id);
  revalidatePath("/ventas");
}
