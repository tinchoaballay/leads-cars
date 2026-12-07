-- Límite de vendedores por agencia. Se ejecuta UNA sola vez, después de 0003.
begin;

alter table public.agencias
  add column max_vendedores integer not null default 5 check (max_vendedores >= 0);

-- No deja sumar ni reactivar un vendedor si la agencia ya llegó al límite.
create function public.controlar_limite_vendedores()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  maximo integer;
begin
  if new.rol = 'vendedor' and new.activo
     and (tg_op = 'INSERT' or not old.activo or old.rol <> 'vendedor') then
    -- "for update" evita que dos altas al mismo tiempo pasen el límite.
    select max_vendedores into maximo from public.agencias where id = new.agencia_id for update;
    if (select count(*) from public.perfiles
        where agencia_id = new.agencia_id and rol = 'vendedor' and activo) >= maximo then
      raise exception 'La agencia ya llegó al límite de % vendedores activos', maximo;
    end if;
  end if;
  return new;
end;
$$;

create trigger perfiles_limite_vendedores
  before insert or update on public.perfiles
  for each row execute function public.controlar_limite_vendedores();

-- Tampoco deja invitar si no queda lugar.
create or replace function public.invitar_vendedor(p_email text)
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
  if (select count(*) from public.perfiles where agencia_id = ag and rol = 'vendedor' and activo)
     >= (select max_vendedores from public.agencias where id = ag) then
    raise exception 'Ya llegaste al límite de vendedores activos';
  end if;
  insert into public.invitaciones (agencia_id, email) values (ag, correo)
  on conflict (agencia_id, email) do update set estado = 'pendiente', creada_en = now();
end;
$$;

-- El panel del superadmin ahora muestra los vendedores.
drop function public.admin_listar_agencias();
create function public.admin_listar_agencias()
returns table (id uuid, nombre text, email text, estado text, prueba_hasta timestamptz,
               activa_hasta timestamptz, tiene_acceso boolean, creada_en timestamptz,
               max_vendedores integer, vendedores_activos text[])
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
           a.estado, a.prueba_hasta, a.activa_hasta, public.agencia_con_acceso(a), a.creada_en,
           a.max_vendedores,
           array(select p.nombre from public.perfiles p
                  where p.agencia_id = a.id and p.rol = 'vendedor' and p.activo
                  order by p.creado_en)
    from public.agencias a
    order by a.creada_en desc;
end;
$$;

create function public.admin_cambiar_limite(p_agencia uuid, p_max integer)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not public.soy_superadmin() then
    raise exception 'Solo para superadmin';
  end if;
  update public.agencias set max_vendedores = p_max where id = p_agencia;
  if not found then
    raise exception 'No existe esa agencia';
  end if;
end;
$$;

revoke execute on function public.admin_listar_agencias(), public.admin_cambiar_limite(uuid, integer)
  from public, anon;
grant execute on function public.admin_listar_agencias(), public.admin_cambiar_limite(uuid, integer)
  to authenticated;

commit;
