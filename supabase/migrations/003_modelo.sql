-- =====================================================================
-- 003 · Ajustes al modelo de datos
-- Correr en Supabase > SQL Editor DESPUÉS de 001 y 002.
-- Va dentro de una transacción: si algo falla, no se aplica nada.
--
-- Qué cambia:
--   1. Dinero en numeric(12,2) en vez de double (sin errores de centavos)
--   2. Insumos: cantidad y mínimo pasan de texto a número
--   3. Datos calculados que ya no se escriben a mano:
--        detalle.subtotal  = cantidad × precio       (columna generada)
--        ventas.total      = suma de su detalle      (trigger)
--        encargos.saldo    = total − anticipo        (columna generada)
--        saldo de crédito  = entregado − pagado      (vista, se quita la columna)
--        entregas.fecha_cobro se llena sola según el cliente (trigger)
--   4. Reglas: valores válidos, montos no negativos, obligatorios, únicos
--   5. Índices para las consultas más comunes
-- =====================================================================

begin;

-- Lo que depende de las columnas que cambian de tipo se quita primero
-- y se vuelve a crear más abajo (así este archivo se puede correr de nuevo).
drop view if exists public.saldos_clientes;
drop view if exists public.entregas_con_saldo;
alter table public.detalle_ventas_mostrador drop column if exists subtotal;
alter table public.encargos drop column if exists saldo;

-- ---------------------------------------------------------------------
-- 1) Dinero y cantidades: double precision -> numeric
--    double guarda 0.1 + 0.2 = 0.30000000000000004; numeric es exacto.
-- ---------------------------------------------------------------------

alter table public.productos
  alter column precio_uni type numeric(12,2) using round(precio_uni::numeric, 2),
  alter column costo_uni  type numeric(12,2) using round(costo_uni::numeric, 2);

alter table public.compras
  alter column total type numeric(12,2) using round(total::numeric, 2);

alter table public.ventas
  alter column total type numeric(12,2) using round(total::numeric, 2);

alter table public.detalle_ventas_mostrador
  alter column cantidad   type numeric(10,3) using round(cantidad::numeric, 3),  -- galletas por kg
  alter column precio_uni type numeric(12,2) using round(precio_uni::numeric, 2);

alter table public.encargos
  alter column anticipo type numeric(12,2) using round(anticipo::numeric, 2),
  alter column total    type numeric(12,2) using round(total::numeric, 2);

alter table public.entregas_credito
  alter column monto type numeric(12,2) using round(monto::numeric, 2);

alter table public.pagos_credito
  alter column monto type numeric(12,2) using round(monto::numeric, 2);


-- ---------------------------------------------------------------------
-- 2) Insumos: texto -> número (lo que no sea número queda vacío)
-- ---------------------------------------------------------------------
alter table public.insumos
  alter column cantidad_aprox type numeric(10,2)
    using case when trim(cantidad_aprox::text) ~ '^\d+(\.\d+)?$' then trim(cantidad_aprox::text)::numeric end,
  alter column minimo_pedir type numeric(10,2)
    using case when trim(minimo_pedir::text) ~ '^\d+(\.\d+)?$' then trim(minimo_pedir::text)::numeric end;


-- ---------------------------------------------------------------------
-- 3) Datos calculados
-- ---------------------------------------------------------------------

-- 3a) Subtotal de cada renglón: siempre cantidad × precio
alter table public.detalle_ventas_mostrador
  add column subtotal numeric(12,2)
  generated always as (round(cantidad * precio_uni, 2)) stored;

-- 3b) Total de la venta = suma de sus renglones, se mantiene solo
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
  return null;
end;
$$;

drop trigger if exists detalle_recalcula_total on public.detalle_ventas_mostrador;
create trigger detalle_recalcula_total
  after insert or update or delete on public.detalle_ventas_mostrador
  for each row execute function public.recalcular_total_venta();

-- Alinea los totales que ya existen
update public.ventas v
set total = coalesce((select sum(d.subtotal) from public.detalle_ventas_mostrador d
                      where d.venta_id = v.id), 0);

-- 3c) Saldo del encargo: lo que falta por cobrar
alter table public.encargos
  add column saldo numeric(12,2)
  generated always as (
    case when estado_pago = 'pagado' then 0
         else greatest(coalesce(total, 0) - coalesce(anticipo, 0), 0)
    end
  ) stored;

-- 3d) Fecha de cobro: si no se manda, se calcula según el cliente
--     (cada 7 días = el viernes siguiente; si no, entrega + N días)
create or replace function public.calcular_fecha_cobro()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  dias      bigint;
  dia_sem   int;   -- lunes = 1 ... viernes = 5 ... domingo = 7
  faltan    int;   -- días hasta el viernes siguiente (1 a 7)
begin
  -- Si cambian la fecha o el cliente y no mandan otra fecha de cobro, se recalcula
  if tg_op = 'UPDATE' and new.fecha_cobro is not distinct from old.fecha_cobro then
    new.fecha_cobro := null;
  end if;

  if new.fecha_cobro is null then
    select frecuencia_cobro_dias into dias
    from public.clientes_mayoristas where id = new.cliente_mayorista_id;

    if coalesce(dias, 7) = 7 then
      dia_sem := extract(isodow from new.fecha_entrega)::int;
      faltan  := (5 - dia_sem + 7) % 7;
      if faltan = 0 then faltan := 7; end if;   -- entregado en viernes: al siguiente
      new.fecha_cobro := new.fecha_entrega + faltan;
    else
      new.fecha_cobro := new.fecha_entrega + dias::int;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists entregas_fecha_cobro on public.entregas_credito;
create trigger entregas_fecha_cobro
  before insert or update of fecha_entrega, cliente_mayorista_id on public.entregas_credito
  for each row execute function public.calcular_fecha_cobro();

-- 3e) Un pago pertenece al mismo cliente que su entrega
create or replace function public.validar_pago_credito()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  cliente_entrega bigint;
begin
  if new.entrega_id is not null then
    select cliente_mayorista_id into cliente_entrega
    from public.entregas_credito where id = new.entrega_id;

    if new.cliente_mayorista_id is null then
      new.cliente_mayorista_id := cliente_entrega;
    elsif new.cliente_mayorista_id <> cliente_entrega then
      raise exception 'El pago es de un cliente distinto al de la entrega %', new.entrega_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists pagos_valida_cliente on public.pagos_credito;
create trigger pagos_valida_cliente
  before insert or update on public.pagos_credito
  for each row execute function public.validar_pago_credito();

-- Las funciones de trigger no se llaman desde la API
revoke all on function public.recalcular_total_venta(), public.calcular_fecha_cobro(),
  public.validar_pago_credito() from public, anon, authenticated;

-- 3f) El saldo de cada cliente se CALCULA, no se guarda
alter table public.clientes_mayoristas drop column if exists saldo;

-- security_invoker: la vista respeta RLS de quien consulta
-- (sin esto, una vista se salta RLS y mostrador podría ver saldos).
create view public.entregas_con_saldo
with (security_invoker = true) as
select
  e.id,
  e.cliente_mayorista_id,
  c.nombre                                  as cliente,
  e.fecha_entrega,
  e.descripcion,
  e.monto,
  coalesce(p.pagado, 0)                     as pagado,
  e.monto - coalesce(p.pagado, 0)           as pendiente,
  e.fecha_cobro,
  (e.monto - coalesce(p.pagado, 0) > 0
   and e.fecha_cobro < public.hoy_local())  as vencida
from public.entregas_credito e
join public.clientes_mayoristas c on c.id = e.cliente_mayorista_id
left join (
  select entrega_id, sum(monto) as pagado
  from public.pagos_credito
  where entrega_id is not null
  group by entrega_id
) p on p.entrega_id = e.id;

create view public.saldos_clientes
with (security_invoker = true) as
select
  c.id                                                         as cliente_mayorista_id,
  c.nombre,
  c.frecuencia_cobro_dias,
  coalesce(sum(e.monto), 0)                                    as total_entregado,
  coalesce(sum(e.pagado), 0)                                   as total_pagado,
  coalesce(sum(e.pendiente), 0)                                as saldo,
  count(*) filter (where e.pendiente > 0)                      as entregas_pendientes,
  min(e.fecha_cobro) filter (where e.pendiente > 0)            as proximo_cobro,
  coalesce(sum(e.pendiente) filter (where e.vencida), 0)       as saldo_vencido
from public.clientes_mayoristas c
left join public.entregas_con_saldo e on e.cliente_mayorista_id = c.id
group by c.id, c.nombre, c.frecuencia_cobro_dias;

revoke all on public.entregas_con_saldo, public.saldos_clientes from anon;
grant select on public.entregas_con_saldo, public.saldos_clientes to authenticated;


-- ---------------------------------------------------------------------
-- 4) Reglas de datos
-- ---------------------------------------------------------------------

-- usuarios ------------------------------------------------------------
update public.usuarios
set "Rol" = translate(lower(trim("Rol")), 'ñáéíóú', 'naeiou');

alter table public.usuarios
  alter column "Nombre" set not null,
  alter column "Email"  set not null,
  alter column "Rol"    set not null;
alter table public.usuarios drop constraint if exists usuarios_rol_valido;
alter table public.usuarios add constraint usuarios_rol_valido
  check ("Rol" in ('duena', 'mostrador', 'produccion'));
drop index if exists usuarios_email_unico;
create unique index usuarios_email_unico on public.usuarios (lower("Email"));

-- productos -----------------------------------------------------------
alter table public.productos
  alter column "Nombre"   set not null,
  alter column precio_uni set not null,
  alter column activo     set default true,
  alter column activo     set not null;
alter table public.productos drop constraint if exists productos_precios_validos;
alter table public.productos add constraint productos_precios_validos
  check (precio_uni >= 0 and (costo_uni is null or costo_uni >= 0));
drop index if exists productos_nombre_unico;
create unique index productos_nombre_unico on public.productos (lower("Nombre"));

-- clientes_mayoristas -------------------------------------------------
alter table public.clientes_mayoristas
  alter column nombre set not null,
  alter column frecuencia_cobro_dias set default 7,
  alter column frecuencia_cobro_dias set not null;
alter table public.clientes_mayoristas drop constraint if exists clientes_frecuencia_valida;
alter table public.clientes_mayoristas add constraint clientes_frecuencia_valida
  check (frecuencia_cobro_dias > 0);
drop index if exists clientes_nombre_unico;
create unique index clientes_nombre_unico on public.clientes_mayoristas (lower(nombre));

-- insumos -------------------------------------------------------------
alter table public.insumos
  alter column nombre set not null,
  alter column unidad set not null;
alter table public.insumos drop constraint if exists insumos_cantidades_validas;
alter table public.insumos add constraint insumos_cantidades_validas
  check ((cantidad_aprox is null or cantidad_aprox >= 0)
     and (minimo_pedir is null or minimo_pedir >= 0));
drop index if exists insumos_nombre_unico;
create unique index insumos_nombre_unico on public.insumos (lower(nombre));

-- compras -------------------------------------------------------------
alter table public.compras
  alter column fecha set not null,
  alter column lugar set not null,
  alter column total set not null;
alter table public.compras drop constraint if exists compras_total_valido;
alter table public.compras add constraint compras_total_valido check (total >= 0);
alter table public.compras drop constraint if exists compras_factura_valida;
alter table public.compras add constraint compras_factura_valida
  check ("Factura" is null or "Factura" in ('si', 'no', 'pendiente'));

-- ventas y detalle ----------------------------------------------------
alter table public.ventas
  alter column fecha set not null,
  alter column total set default 0,
  alter column total set not null;

alter table public.detalle_ventas_mostrador
  alter column venta_id    set not null,
  alter column producto_id set not null,
  alter column cantidad    set not null,
  alter column precio_uni  set not null;
alter table public.detalle_ventas_mostrador drop constraint if exists detalle_valores_validos;
alter table public.detalle_ventas_mostrador add constraint detalle_valores_validos
  check (cantidad > 0 and precio_uni >= 0);

-- Si la dueña borra una venta, se van sus renglones
alter table public.detalle_ventas_mostrador
  drop constraint if exists detalle_ventas_mostrador_venta_id_fkey;
alter table public.detalle_ventas_mostrador
  add constraint detalle_ventas_mostrador_venta_id_fkey
  foreign key (venta_id) references public.ventas (id) on delete cascade;

-- encargos ------------------------------------------------------------
alter table public.encargos
  alter column nombre_cliente set not null,
  alter column fecha_pedido   set not null,
  alter column fecha_entrega  set not null,
  alter column descripcion    set not null,
  alter column total          set not null,
  alter column anticipo       set default 0,
  alter column anticipo       set not null,
  alter column estado_pago    set default 'pendiente',
  alter column estado_pago    set not null;
alter table public.encargos drop constraint if exists encargos_estado_valido;
alter table public.encargos add constraint encargos_estado_valido
  check (estado_pago in ('pagado', 'parcial', 'pendiente'));
alter table public.encargos drop constraint if exists encargos_montos_validos;
alter table public.encargos add constraint encargos_montos_validos
  check (total >= 0 and anticipo >= 0 and anticipo <= total);
alter table public.encargos drop constraint if exists encargos_fechas_validas;
alter table public.encargos add constraint encargos_fechas_validas
  check (fecha_entrega >= fecha_pedido);

-- entregas_credito ----------------------------------------------------
alter table public.entregas_credito
  alter column cliente_mayorista_id set not null,
  alter column fecha_entrega        set not null,
  alter column monto                set not null;
alter table public.entregas_credito drop constraint if exists entregas_monto_valido;
alter table public.entregas_credito add constraint entregas_monto_valido check (monto > 0);

-- pagos_credito -------------------------------------------------------
-- fecha_pago se deja opcional: hay pagos históricos sin día ("oct")
alter table public.pagos_credito
  alter column cliente_mayorista_id set not null,
  alter column monto                set not null,
  alter column fecha_pago           set default public.hoy_local();
alter table public.pagos_credito drop constraint if exists pagos_monto_valido;
alter table public.pagos_credito add constraint pagos_monto_valido check (monto > 0);


-- ---------------------------------------------------------------------
-- 5) Índices para lo que más se consulta
-- ---------------------------------------------------------------------
create index if not exists ventas_fecha_idx          on public.ventas (fecha);
create index if not exists ventas_usuario_fecha_idx  on public.ventas (usuario_id, fecha);
create index if not exists detalle_venta_idx         on public.detalle_ventas_mostrador (venta_id);
create index if not exists detalle_producto_idx      on public.detalle_ventas_mostrador (producto_id);
create index if not exists encargos_entrega_idx      on public.encargos (fecha_entrega);
create index if not exists entregas_cliente_idx      on public.entregas_credito (cliente_mayorista_id);
create index if not exists entregas_cobro_idx        on public.entregas_credito (fecha_cobro);
create index if not exists pagos_entrega_idx         on public.pagos_credito (entrega_id);
create index if not exists pagos_cliente_idx         on public.pagos_credito (cliente_mayorista_id);
create index if not exists compras_fecha_idx         on public.compras (fecha);

commit;
