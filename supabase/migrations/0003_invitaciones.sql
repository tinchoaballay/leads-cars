-- Invitación de vendedores. Se ejecuta UNA sola vez, después de 0002.
begin;

create table public.invitaciones (
  agencia_id uuid not null references public.agencias (id) on delete cascade,
  email text not null check (email = lower(trim(email)) and email like '%_@_%'),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aceptada', 'anulada')),
  creada_en timestamptz not null default now(),
  primary key (agencia_id, email)
);
-- Sin acceso directo desde la app: todo pasa por las funciones de abajo.
alter table public.invitaciones enable row level security;
revoke all on public.invitaciones from anon, authenticated;

create function public.invitar_vendedor(p_email text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  ag uuid := public.mi_agencia_id();
  correo text := lower(trim(p_email));
begin
  if ag is null or not public.soy_gerente() then
    raise exception 'Solo el gerente puede invitar';
  end if;
  if exists (select 1 from public.perfiles p join auth.users u on u.id = p.id where lower(u.email) = correo) then
    raise exception 'Ese email ya pertenece a una agencia';
  end if;
  insert into public.invitaciones (agencia_id, email) values (ag, correo)
  on conflict (agencia_id, email) do update set estado = 'pendiente', creada_en = now();
end;
$$;

create function public.anular_invitacion(p_email text)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if public.mi_agencia_id() is null or not public.soy_gerente() then
    raise exception 'Solo el gerente puede anular';
  end if;
  update public.invitaciones set estado = 'anulada'
   where agencia_id = public.mi_agencia_id() and email = p_email and estado = 'pendiente';
end;
$$;

create function public.invitaciones_pendientes()
returns setof text language sql stable security definer set search_path = public
as $$
  select email from public.invitaciones
  where agencia_id = public.mi_agencia_id() and public.soy_gerente() and estado = 'pendiente'
  order by creada_en
$$;

-- La invitación que le corresponde a quien está logueado (solo con email confirmado).
create function public.mi_invitacion()
returns table (agencia_id uuid, agencia text)
language sql stable security definer set search_path = public
as $$
  select a.id, a.nombre
  from public.invitaciones i
  join public.agencias a on a.id = i.agencia_id
  join auth.users u on lower(u.email) = i.email
  where u.id = auth.uid() and u.email_confirmed_at is not null
    and i.estado = 'pendiente' and public.agencia_con_acceso(a)
  order by i.creada_en desc
  limit 1
$$;

create function public.aceptar_invitacion(p_nombre text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  ag uuid;
begin
  select m.agencia_id into ag from public.mi_invitacion() m;
  if ag is null then
    raise exception 'No hay una invitación vigente para tu email';
  end if;
  if coalesce(trim(p_nombre), '') = '' then
    raise exception 'Falta tu nombre';
  end if;
  insert into public.perfiles (id, agencia_id, nombre, rol)
  values (auth.uid(), ag, trim(p_nombre), 'vendedor');
  update public.invitaciones set estado = 'aceptada'
   where agencia_id = ag and email = (select lower(email) from auth.users where id = auth.uid());
end;
$$;

revoke execute on function
  public.invitar_vendedor(text), public.anular_invitacion(text), public.invitaciones_pendientes(),
  public.mi_invitacion(), public.aceptar_invitacion(text)
  from public, anon;
grant execute on function
  public.invitar_vendedor(text), public.anular_invitacion(text), public.invitaciones_pendientes(),
  public.mi_invitacion(), public.aceptar_invitacion(text)
  to authenticated;

commit;
