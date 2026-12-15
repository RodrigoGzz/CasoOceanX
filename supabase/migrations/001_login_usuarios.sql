-- =====================================================================
-- 001 · Liga las cuentas de Supabase Auth con la tabla usuarios
-- Correr en Supabase > SQL Editor DESPUÉS de crear las cuentas en
-- Authentication > Users (mismos correos que en la tabla usuarios).
-- Se puede correr más de una vez sin romper nada.
-- =====================================================================

-- 1) Columna que une cada usuario con su cuenta de Auth
alter table public.usuarios
  add column if not exists auth_id uuid unique references auth.users (id) on delete set null;

-- 2) Liga las cuentas que ya existen, por correo
update public.usuarios u
set auth_id = a.id
from auth.users a
where lower(a.email) = lower(u."Email")
  and u.auth_id is null;

-- 3) Las cuentas que se creen después se ligan solas
create or replace function public.ligar_usuario_auth()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.usuarios
  set auth_id = new.id
  where lower("Email") = lower(new.email)
    and auth_id is null;
  return new;
end;
$$;

drop trigger if exists al_crear_cuenta on auth.users;
create trigger al_crear_cuenta
  after insert on auth.users
  for each row execute function public.ligar_usuario_auth();

-- 4) Rol de quien hace la consulta. Las políticas RLS de las demás tablas
--    lo usarán: rol_actual() = 'duena', etc.
--    security definer: puede leer usuarios aunque RLS lo limite.
create or replace function public.rol_actual()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select lower("Rol") from public.usuarios where auth_id = auth.uid()
$$;

revoke all on function public.rol_actual() from public, anon;
grant execute on function public.rol_actual() to authenticated;

-- 5) RLS en usuarios: cada quien ve su propio registro; la dueña ve todos.
--    Nadie con la llave pública puede crear, cambiar ni borrar usuarios.
alter table public.usuarios enable row level security;

drop policy if exists usuarios_select on public.usuarios;
create policy usuarios_select on public.usuarios
  for select to authenticated
  using (auth_id = auth.uid() or public.rol_actual() = 'duena');

-- 6) Las contraseñas las guarda Supabase Auth (cifradas). Esta columna
--    está vacía y sobra; quitarla evita que alguien la llene por error.
alter table public.usuarios drop column if exists password;
