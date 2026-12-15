-- =====================================================================
-- 004 · Una venta sin productos no existe
-- Al quitar el último renglón, la venta se borraba de su detalle pero
-- quedaba con total $0 (y seguía apareciendo en el resumen de la dueña).
-- Correr en Supabase > SQL Editor DESPUÉS de 003.
-- =====================================================================

begin;

create or replace function public.recalcular_total_venta()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  ids bigint[];
begin
  ids := array_remove(array[
    case when tg_op <> 'INSERT' then old.venta_id end,
    case when tg_op <> 'DELETE' then new.venta_id end
  ], null);

  update public.ventas v
  set total = coalesce((select sum(d.subtotal)
                        from public.detalle_ventas_mostrador d
                        where d.venta_id = v.id), 0)
  where v.id = any(ids);

  -- Se quedó sin renglones: se borra (mostrador no puede borrar ventas, por eso va aquí)
  delete from public.ventas v
  where v.id = any(ids)
    and not exists (select 1 from public.detalle_ventas_mostrador d where d.venta_id = v.id);

  return null;
end;
$$;

-- Limpia las ventas vacías que ya existan
delete from public.ventas v
where not exists (select 1 from public.detalle_ventas_mostrador d where d.venta_id = v.id);

commit;
