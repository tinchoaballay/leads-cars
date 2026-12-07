-- =====================================================================
-- Leads Automotor — superadmin, registro gratuito y prueba de 14 días
-- Archivo: supabase/migrations/0002_superadmin_y_prueba.sql
-- Se ejecuta UNA sola vez, DESPUÉS de 0001.
-- =====================================================================
begin;

-- ---------- Estado de cada agencia ----------
alter table public.agencias
  add column estado text not null default 'prueba'
    check (estado in ('prueba', 'activa', 'suspendida')),
  add column prueba_hasta timestamptz not null default (now() + interval '14 days'),
  add column activa_hasta timestamptz;  -- null con estado 'activa' = sin vencimiento

-- El gerente solo puede cambiar el nombre (si no, podría extenderse la prueba).
revoke update on public.agencias from authenticated;
grant update (nombre) on public.agencias to authenticated;

-- ---------- Superadmins (solo se cargan desde el SQL Editor) ----------
create table public.superadmins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.superadmins enable row level security;
revoke all on public.superadmins from anon, authenticated;

create function public.soy_superadmin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.superadmins where user_id = auth.uid()) $$;

create function public.agencia_con_acceso(a public.agencias)
returns boolean language sql stable set search_path = public
as $$
  select case a.estado
    when 'prueba' then a.prueba_hasta > now()
    when 'activa' then a.activa_hasta is null or a.activa_hasta > now()
    else false
  end
$$;

-- Todas las reglas de 0001 pasan por esta función: sin acceso, no se ve ni se carga nada.
create or replace function public.mi_agencia_id()
returns uuid language sql stable security definer set search_path = public
as $$
  select p.agencia_id
  from public.perfiles p
  join public.agencias a on a.id = p.agencia_id
  where p.id = auth.uid() and p.activo and public.agencia_con_acceso(a)
$$;

-- Lo que la app consulta al entrar, aunque la agencia esté bloqueada.
create function public.mi_estado()
returns table (agencia text, nombre text, rol text, estado text, vence_en timestamptz, tiene_acceso boolean)
language sql stable security definer set search_path = public
as $$
  select a.nombre, p.nombre, p.rol, a.estado,
         case a.estado when 'prueba' then a.prueba_hasta when 'activa' then a.activa_hasta end,
         p.activo and public.agencia_con_acceso(a)
  from public.perfiles p
  join public.agencias a on a.id = p.agencia_id
  where p.id = auth.uid()
$$;

-- ---------- Registro gratuito: crea la agencia y deja a la persona como gerente ----------
create function public.registrar_agencia(nombre_agencia text, nombre_persona text)
returns uuid language plpgsql security definer set search_path = public
as $$
declare
  nueva uuid;
begin
  if auth.uid() is null then
    raise exception 'Hay que iniciar sesión';
  end if;
  if exists (select 1 from public.perfiles where id = auth.uid()) then
    raise exception 'Este usuario ya pertenece a una agencia';
  end if;
  if coalesce(trim(nombre_agencia), '') = '' or coalesce(trim(nombre_persona), '') = '' then
    raise exception 'Faltan el nombre de la agencia o el tuyo';
  end if;
  insert into public.agencias (nombre) values (trim(nombre_agencia)) returning id into nueva;
  insert into public.perfiles (id, agencia_id, nombre, rol)
  values (auth.uid(), nueva, trim(nombre_persona), 'gerente');
  return nueva;
end;
$$;

-- ---------- Panel del superadmin (ve cuentas, no ve leads ni clientes) ----------
create function public.admin_listar_agencias()
returns table (id uuid, nombre text, email text, estado text, prueba_hasta timestamptz,
               activa_hasta timestamptz, tiene_acceso boolean, creada_en timestamptz)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.soy_superadmin() then
    raise exception 'Solo para superadmin';
  end if;
  return query
    select a.id, a.nombre,
           (select u.email::text from public.perfiles p join auth.users u on u.id = p.id
             where p.agencia_id = a.id and p.rol = 'gerente'
             order by p.creado_en limit 1),
           a.estado, a.prueba_hasta, a.activa_hasta, public.agencia_con_acceso(a), a.creada_en
    from public.agencias a
    order by a.creada_en desc;
end;
$$;

-- Activar (con o sin fecha de vencimiento) o suspender una agencia.
create function public.admin_cambiar_estado(p_agencia uuid, p_estado text, p_hasta timestamptz default null)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not public.soy_superadmin() then
    raise exception 'Solo para superadmin';
  end if;
  if p_estado is null or p_estado not in ('activa', 'suspendida') then
    raise exception 'El estado tiene que ser activa o suspendida';
  end if;
  update public.agencias
     set estado = p_estado,
         activa_hasta = case when p_estado = 'activa' then p_hasta end
   where id = p_agencia;
  if not found then
    raise exception 'No existe esa agencia';
  end if;
end;
$$;

-- ---------- Permisos de las funciones: nada para usuarios sin sesión ----------
revoke execute on function
  public.soy_superadmin(), public.mi_estado(), public.registrar_agencia(text, text),
  public.admin_listar_agencias(), public.admin_cambiar_estado(uuid, text, timestamptz)
  from public, anon;
grant execute on function
  public.soy_superadmin(), public.mi_estado(), public.registrar_agencia(text, text),
  public.admin_listar_agencias(), public.admin_cambiar_estado(uuid, text, timestamptz)
  to authenticated;

commit;
