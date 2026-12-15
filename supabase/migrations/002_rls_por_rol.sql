-- =====================================================================
-- 002 · Permisos por rol con RLS (Row Level Security)
-- Correr en Supabase > SQL Editor DESPUÉS de 001_login_usuarios.sql.
-- Se puede correr más de una vez.
--
-- Idea: la app usa la llave pública, que cualquiera puede ver en el
-- navegador. Lo que protege los datos NO es esconder botones, sino que
-- la base de datos revisa en cada consulta quién la hace y qué rol tiene.
--
--                        duena   mostrador          produccion
--   usuarios             todo    solo su registro   solo su registro
--   productos            todo    leer               leer
--   ventas + detalle     todo    lo que capturó HOY nada
--   encargos             todo    leer/crear/editar  leer
--   insumos              todo    nada               leer/crear/editar
--   compras              todo    nada               nada
--   clientes_mayoristas  todo    nada               nada
--   entregas_credito     todo    nada               nada
--   pagos_credito        todo    nada               nada
--   sin sesión (anon)    nada en ninguna tabla
-- =====================================================================


-- ---------------------------------------------------------------------
-- Funciones de apoyo
-- security definer: pueden leer usuarios aunque RLS lo limite.
-- ---------------------------------------------------------------------

-- Rol de quien hace la consulta: 'duena' | 'mostrador' | 'produccion' | null
-- (acepta 'Dueña' con ñ o mayúsculas)
create or replace function public.rol_actual()
returns text
language sql stable security definer
set search_path = public
as $$
  select translate(lower(trim("Rol")), 'ñáéíóú', 'naeiou')
  from public.usuarios
  where auth_id = auth.uid()
$$;

-- id en la tabla usuarios de quien hace la consulta (para usuario_id)
create or replace function public.usuario_actual_id()
returns bigint
language sql stable security definer
set search_path = public
as $$
  select id from public.usuarios where auth_id = auth.uid()
$$;

-- "Hoy" en Monterrey. current_date de Supabase está en UTC: a las 7 pm
-- en Monterrey ya sería "mañana" y la captura del cierre quedaría en otro día.
create or replace function public.hoy_local()
returns date
language sql stable
as $$
  select (now() at time zone 'America/Monterrey')::date
$$;

revoke all on function public.rol_actual(), public.usuario_actual_id(), public.hoy_local()
  from public, anon;
grant execute on function public.rol_actual(), public.usuario_actual_id(), public.hoy_local()
  to authenticated;

-- La función del trigger de 001 no debe poder llamarse desde la API
revoke all on function public.ligar_usuario_auth() from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- Sin sesión no hay acceso a nada (además de RLS, se quitan los permisos)
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;


-- ---------------------------------------------------------------------
-- Encender RLS en todas las tablas. Con RLS encendido y sin política
-- que lo permita, la respuesta es "cero filas": se niega por defecto.
-- ---------------------------------------------------------------------
alter table public.usuarios                  enable row level security;
alter table public.productos                 enable row level security;
alter table public.ventas                    enable row level security;
alter table public.detalle_ventas_mostrador  enable row level security;
alter table public.encargos                  enable row level security;
alter table public.insumos                   enable row level security;
alter table public.compras                   enable row level security;
alter table public.clientes_mayoristas       enable row level security;
alter table public.entregas_credito          enable row level security;
alter table public.pagos_credito             enable row level security;

-- Nota: se escribe (select public.rol_actual()) entre paréntesis para que
-- Postgres lo calcule una vez por consulta y no una vez por fila.


-- ---------------------------------------------------------------------
-- usuarios (la política de lectura viene de 001; aquí solo se re-crea)
-- Crear/cambiar usuarios se hace desde el panel de Supabase, no desde la app.
-- ---------------------------------------------------------------------
drop policy if exists usuarios_select on public.usuarios;
create policy usuarios_select on public.usuarios
  for select to authenticated
  using (auth_id = (select auth.uid()) or (select public.rol_actual()) = 'duena');


-- ---------------------------------------------------------------------
-- productos: todos leen el catálogo (mostrador necesita los precios);
-- solo la dueña lo modifica.
-- ---------------------------------------------------------------------
drop policy if exists productos_select on public.productos;
create policy productos_select on public.productos
  for select to authenticated
  using ((select public.rol_actual()) is not null);

drop policy if exists productos_duena on public.productos;
create policy productos_duena on public.productos
  for all to authenticated
  using ((select public.rol_actual()) = 'duena')
  with check ((select public.rol_actual()) = 'duena');


-- ---------------------------------------------------------------------
-- ventas: la dueña ve todo. Mostrador captura y solo ve SUS ventas de HOY
-- (para poder corregir la captura), nunca el histórico ni los totales
-- de otros días.
-- ---------------------------------------------------------------------
drop policy if exists ventas_duena on public.ventas;
create policy ventas_duena on public.ventas
  for all to authenticated
  using ((select public.rol_actual()) = 'duena')
  with check ((select public.rol_actual()) = 'duena');

drop policy if exists ventas_mostrador_select on public.ventas;
create policy ventas_mostrador_select on public.ventas
  for select to authenticated
  using (
    (select public.rol_actual()) = 'mostrador'
    and usuario_id = (select public.usuario_actual_id())
    and fecha = (select public.hoy_local())
  );

drop policy if exists ventas_mostrador_insert on public.ventas;
create policy ventas_mostrador_insert on public.ventas
  for insert to authenticated
  with check (
    (select public.rol_actual()) = 'mostrador'
    and usuario_id = (select public.usuario_actual_id())
    and fecha = (select public.hoy_local())
  );

drop policy if exists ventas_mostrador_update on public.ventas;
create policy ventas_mostrador_update on public.ventas
  for update to authenticated
  using (
    (select public.rol_actual()) = 'mostrador'
    and usuario_id = (select public.usuario_actual_id())
    and fecha = (select public.hoy_local())
  )
  with check (
    (select public.rol_actual()) = 'mostrador'
    and usuario_id = (select public.usuario_actual_id())
    and fecha = (select public.hoy_local())
  );


-- ---------------------------------------------------------------------
-- detalle_ventas_mostrador: sigue a su venta. Mostrador puede leer,
-- agregar, corregir y quitar renglones solo de su venta de hoy.
-- ---------------------------------------------------------------------
drop policy if exists detalle_duena on public.detalle_ventas_mostrador;
create policy detalle_duena on public.detalle_ventas_mostrador
  for all to authenticated
  using ((select public.rol_actual()) = 'duena')
  with check ((select public.rol_actual()) = 'duena');

drop policy if exists detalle_mostrador on public.detalle_ventas_mostrador;
create policy detalle_mostrador on public.detalle_ventas_mostrador
  for all to authenticated
  using (
    (select public.rol_actual()) = 'mostrador'
    and exists (
      select 1 from public.ventas v
      where v.id = detalle_ventas_mostrador.venta_id
        and v.usuario_id = (select public.usuario_actual_id())
        and v.fecha = (select public.hoy_local())
    )
  )
  with check (
    (select public.rol_actual()) = 'mostrador'
    and exists (
      select 1 from public.ventas v
      where v.id = detalle_ventas_mostrador.venta_id
        and v.usuario_id = (select public.usuario_actual_id())
        and v.fecha = (select public.hoy_local())
    )
  );


-- ---------------------------------------------------------------------
-- encargos: mostrador los captura y actualiza (anticipo, pagos);
-- producción solo los lee para saber qué sale mañana; borrar, solo la dueña.
-- ---------------------------------------------------------------------
drop policy if exists encargos_select on public.encargos;
create policy encargos_select on public.encargos
  for select to authenticated
  using ((select public.rol_actual()) in ('duena', 'mostrador', 'produccion'));

drop policy if exists encargos_insert on public.encargos;
create policy encargos_insert on public.encargos
  for insert to authenticated
  with check (
    (select public.rol_actual()) = 'duena'
    or ((select public.rol_actual()) = 'mostrador'
        and usuario_id = (select public.usuario_actual_id()))
  );

drop policy if exists encargos_update on public.encargos;
create policy encargos_update on public.encargos
  for update to authenticated
  using ((select public.rol_actual()) in ('duena', 'mostrador'))
  with check ((select public.rol_actual()) in ('duena', 'mostrador'));

drop policy if exists encargos_delete on public.encargos;
create policy encargos_delete on public.encargos
  for delete to authenticated
  using ((select public.rol_actual()) = 'duena');


-- ---------------------------------------------------------------------
-- insumos: Toño hace el conteo; mostrador no entra; borrar, solo la dueña.
-- ---------------------------------------------------------------------
drop policy if exists insumos_select on public.insumos;
create policy insumos_select on public.insumos
  for select to authenticated
  using ((select public.rol_actual()) in ('duena', 'produccion'));

drop policy if exists insumos_insert on public.insumos;
create policy insumos_insert on public.insumos
  for insert to authenticated
  with check ((select public.rol_actual()) in ('duena', 'produccion'));

drop policy if exists insumos_update on public.insumos;
create policy insumos_update on public.insumos
  for update to authenticated
  using ((select public.rol_actual()) in ('duena', 'produccion'))
  with check ((select public.rol_actual()) in ('duena', 'produccion'));

drop policy if exists insumos_delete on public.insumos;
create policy insumos_delete on public.insumos
  for delete to authenticated
  using ((select public.rol_actual()) = 'duena');


-- ---------------------------------------------------------------------
-- Solo la dueña: compras y todo lo de crédito
-- ---------------------------------------------------------------------
drop policy if exists compras_duena on public.compras;
create policy compras_duena on public.compras
  for all to authenticated
  using ((select public.rol_actual()) = 'duena')
  with check ((select public.rol_actual()) = 'duena');

drop policy if exists clientes_duena on public.clientes_mayoristas;
create policy clientes_duena on public.clientes_mayoristas
  for all to authenticated
  using ((select public.rol_actual()) = 'duena')
  with check ((select public.rol_actual()) = 'duena');

drop policy if exists entregas_duena on public.entregas_credito;
create policy entregas_duena on public.entregas_credito
  for all to authenticated
  using ((select public.rol_actual()) = 'duena')
  with check ((select public.rol_actual()) = 'duena');

drop policy if exists pagos_duena on public.pagos_credito;
create policy pagos_duena on public.pagos_credito
  for all to authenticated
  using ((select public.rol_actual()) = 'duena')
  with check ((select public.rol_actual()) = 'duena');
