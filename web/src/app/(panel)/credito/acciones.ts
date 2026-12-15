"use server";

import { revalidatePath } from "next/cache";
import { exigirSeccion } from "@/lib/auth/sesion";
import { createClient } from "@/lib/supabase/server";
import { hoyMonterrey, pesos } from "@/lib/fecha";

type ValoresEntrega = Record<"cliente_mayorista_id" | "fecha_entrega" | "descripcion" | "monto", string>;
export type EstadoEntrega = { error?: string; valores?: ValoresEntrega } | undefined;
export type EstadoPago = { error?: string } | undefined;

export async function registrarEntrega(_previo: EstadoEntrega, formData: FormData): Promise<EstadoEntrega> {
  await exigirSeccion("credito");
  const valores: ValoresEntrega = {
    cliente_mayorista_id: String(formData.get("cliente_mayorista_id") ?? ""),
    fecha_entrega: String(formData.get("fecha_entrega") ?? ""),
    descripcion: String(formData.get("descripcion") ?? "").trim(),
    monto: String(formData.get("monto") ?? ""),
  };
  const fallo = (error: string) => ({ error, valores });

  const clienteId = Number(valores.cliente_mayorista_id);
  const monto = Number(valores.monto);
  if (!Number.isInteger(clienteId) || clienteId <= 0) return fallo("Elige el cliente.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valores.fecha_entrega) || valores.fecha_entrega > hoyMonterrey()) {
    return fallo("La fecha de entrega no puede ser futura.");
  }
  if (!valores.descripcion) return fallo("Escribe qué se llevó.");
  if (!(monto > 0)) return fallo("El monto debe ser mayor a 0.");

  const supabase = await createClient();
  // fecha_cobro la calcula un trigger según la frecuencia de cobro del cliente
  const { error } = await supabase.from("entregas_credito").insert({
    cliente_mayorista_id: clienteId,
    fecha_entrega: valores.fecha_entrega,
    descripcion: valores.descripcion,
    monto,
  });
  if (error) return fallo("No se pudo guardar. Intenta de nuevo.");

  revalidatePath("/credito");
  return {};
}

export async function registrarPago(entregaId: number, _previo: EstadoPago, formData: FormData): Promise<EstadoPago> {
  await exigirSeccion("credito");
  const monto = Number(formData.get("monto"));
  const metodo = String(formData.get("metodo") ?? "");
  if (!(monto > 0)) return { error: "El monto debe ser mayor a 0." };
  if (metodo !== "efectivo" && metodo !== "transferencia") return { error: "Elige cómo pagó." };

  const supabase = await createClient();
  const { data: entrega } = await supabase
    .from("entregas_con_saldo")
    .select("pendiente")
    .eq("id", entregaId)
    .maybeSingle();
  if (!entrega) return { error: "No se encontró la entrega." };
  if (monto > Number(entrega.pendiente) + 0.005) {
    return { error: `Solo faltan ${pesos(entrega.pendiente)} de esta entrega.` };
  }

  // cliente_mayorista_id lo llena un trigger a partir de la entrega; fecha_pago es hoy por defecto
  const { error } = await supabase.from("pagos_credito").insert({ entrega_id: entregaId, monto, metodo });
  if (error) return { error: "No se pudo guardar. Intenta de nuevo." };

  revalidatePath("/credito");
  return {};
}
