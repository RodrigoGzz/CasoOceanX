"use server";

import { revalidatePath } from "next/cache";
import { exigirSeccion } from "@/lib/auth/sesion";
import { createClient } from "@/lib/supabase/server";
import { hoyMonterrey } from "@/lib/fecha";

type Valores = Record<"nombre_cliente" | "telefono" | "fecha_entrega" | "descripcion" | "total" | "anticipo", string>;
export type EstadoEncargo = { error?: string; valores?: Valores } | undefined;

export async function crearEncargo(_previo: EstadoEncargo, formData: FormData): Promise<EstadoEncargo> {
  const usuario = await exigirSeccion("encargos");
  const valores: Valores = {
    nombre_cliente: String(formData.get("nombre_cliente") ?? "").trim(),
    telefono: String(formData.get("telefono") ?? "").replace(/\D/g, ""),
    fecha_entrega: String(formData.get("fecha_entrega") ?? ""),
    descripcion: String(formData.get("descripcion") ?? "").trim(),
    total: String(formData.get("total") ?? ""),
    anticipo: String(formData.get("anticipo") ?? "0") || "0",
  };
  // Se regresan los valores para que el formulario no se borre si hay error
  const fallo = (error: string) => ({ error, valores });

  const hoy = hoyMonterrey();
  const total = Number(valores.total);
  const anticipo = Number(valores.anticipo);

  if (!valores.nombre_cliente || !valores.descripcion) return fallo("Falta el nombre del cliente o la descripción.");
  if (valores.telefono && valores.telefono.length !== 10) return fallo("El teléfono debe tener 10 dígitos.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valores.fecha_entrega) || valores.fecha_entrega < hoy) {
    return fallo("La fecha de entrega debe ser hoy o después.");
  }
  if (!(total > 0)) return fallo("El total debe ser mayor a 0.");
  if (!(anticipo >= 0) || anticipo > total) return fallo("El anticipo no puede ser mayor al total.");

  const supabase = await createClient();
  const { error } = await supabase.from("encargos").insert({
    usuario_id: usuario.id,
    nombre_cliente: valores.nombre_cliente,
    telefono: valores.telefono || null,
    fecha_pedido: hoy,
    fecha_entrega: valores.fecha_entrega,
    descripcion: valores.descripcion,
    total,
    anticipo,
    estado_pago: anticipo === total ? "pagado" : anticipo > 0 ? "parcial" : "pendiente",
  });
  if (error) return fallo("No se pudo guardar. Intenta de nuevo.");

  revalidatePath("/encargos");
  return {};
}

/** El cliente pagó el resto al recoger: el saldo queda en 0 (columna calculada). */
export async function liquidarEncargo(id: number) {
  await exigirSeccion("encargos");
  const supabase = await createClient();
  await supabase.from("encargos").update({ estado_pago: "pagado" }).eq("id", id);
  revalidatePath("/encargos");
}
