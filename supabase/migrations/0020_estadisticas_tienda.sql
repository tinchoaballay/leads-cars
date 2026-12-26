-- Estadísticas de la tienda: vistas y clics por unidad (contadores diarios, sin datos personales)
-- y búsquedas de visitantes que no encontraron nada. Aditivo: tablas y funciones nuevas.
-- Los días se cuentan en hora de Argentina.
begin;

create table public.unidad_stats_dia (
  unidad_id uuid not null,
  agencia_id uuid not null,
  dia date not null,
  vistas_catalogo integer not null default 0,
  vistas_ficha integer not null default 0,
  clics_whatsapp integer not null default 0,
  primary key (unidad_id, dia),
  foreign key (unidad_id, agencia_id) references public.unidades (id, agencia_id) on delete cascade
);
create index unidad_stats_dia_agencia_idx on public.unidad_stats_dia (agencia_id, dia);
alter table public.unidad_stats_dia enable row level security;
create policy stats_ver on public.unidad_stats_dia for select to authenticated using (agencia_id = public.mi_agencia_id());
grant select on public.unidad_stats_dia to authenticated;

create table public.tienda_busquedas_dia (
  agencia_id uuid not null references public.agencias (id) on delete cascade,
  dia date not null,
  clave text not null check (length(clave) between 2 and 80),
  veces integer not null default 1,
  primary key (agencia_id, dia, clave)
);
alter table public.tienda_busquedas_dia enable row level security;
create policy busquedas_ver on public.tienda_busquedas_dia for select to authenticated using (agencia_id = public.mi_agencia_id());
grant select on public.tienda_busquedas_dia to authenticated;

-- Lo único que puede escribir el público. Silenciosa: ante cualquier dato raro no hace nada.
-- Topes: 5.000 por contador y día, 300 búsquedas distintas por agencia y día.
create function public.tienda_registrar(p_slug text, p_evento text, p_unidades uuid[] default null, p_clave text default null)
returns void language plpgsql security definer set search_path = public
as $$
declare
  a public.agencias;
  v_dia date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_clave text;
begin
  select * into a from public.agencias where slug = lower(trim(coalesce(p_slug, '')));
  if not found or not public.agencia_con_acceso(a) then return; end if;

  if p_evento in ('catalogo', 'ficha', 'wpp') then
    if p_unidades is null or cardinality(p_unidades) = 0 then return; end if;
    insert into public.unidad_stats_dia (unidad_id, agencia_id, dia, vistas_catalogo, vistas_ficha, clics_whatsapp)
    select u.id, u.agencia_id, v_dia, (p_evento = 'catalogo')::int, (p_evento = 'ficha')::int, (p_evento = 'wpp')::int
      from public.unidades u
     where u.id = any (case when p_evento = 'catalogo' then p_unidades[1:60] else p_unidades[1:1] end)
       and u.agencia_id = a.id and u.publicada and u.estado in ('disponible', 'reservada')
    on conflict (unidad_id, dia) do update set
      vistas_catalogo = least(public.unidad_stats_dia.vistas_catalogo + excluded.vistas_catalogo, 5000),
      vistas_ficha = least(public.unidad_stats_dia.vistas_ficha + excluded.vistas_ficha, 5000),
      clics_whatsapp = least(public.unidad_stats_dia.clics_whatsapp + excluded.clics_whatsapp, 5000);

  elsif p_evento = 'busqueda_vacia' then
    -- Solo texto simple: letras, números y unos pocos signos. Nada de código ni enlaces.
    v_clave := left(trim(regexp_replace(lower(coalesce(p_clave, '')), '[^a-z0-9áéíóúüñ·.+ -]', ' ', 'g')), 80);
    v_clave := regexp_replace(v_clave, '\s+', ' ', 'g');
    if length(v_clave) < 2 then return; end if;
    if (select count(*) from public.tienda_busquedas_dia where agencia_id = a.id and dia = v_dia) >= 300
       and not exists (select 1 from public.tienda_busquedas_dia where agencia_id = a.id and dia = v_dia and clave = v_clave) then
      return;
    end if;
    insert into public.tienda_busquedas_dia (agencia_id, dia, clave) values (a.id, v_dia, v_clave)
    on conflict (agencia_id, dia, clave) do update set veces = least(public.tienda_busquedas_dia.veces + 1, 5000);
  end if;
end;
$$;
revoke execute on function public.tienda_registrar(text, text, uuid[], text) from public;
grant execute on function public.tienda_registrar(text, text, uuid[], text) to anon, authenticated;

-- Totales por unidad de los últimos N días (para el ítem de cada card del stock).
create function public.stats_unidades(p_dias integer default 30)
returns table (unidad_id uuid, catalogo bigint, ficha bigint, whatsapp bigint)
language sql stable set search_path = public
as $$
  select s.unidad_id, sum(s.vistas_catalogo), sum(s.vistas_ficha), sum(s.clics_whatsapp)
    from public.unidad_stats_dia s
   where s.dia > (now() at time zone 'America/Argentina/Buenos_Aires')::date - greatest(least(p_dias, 365), 1)
   group by s.unidad_id;
$$;
revoke execute on function public.stats_unidades(integer) from public, anon;
grant execute on function public.stats_unidades(integer) to authenticated;

-- Rendimiento de una unidad: período actual, anterior, serie diaria, consultas y datos para el diagnóstico.
-- Devuelve los números de la agencia completa (un vendedor también ve cuánto se consultó, no los leads ajenos).
create function public.rendimiento_unidad(p_unidad uuid, p_dias integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare
  u public.unidades;
  n integer := greatest(least(p_dias, 90), 1);
  hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_actual jsonb; v_previo jsonb; v_serie jsonb; v_cons int; v_cons_prev int; v_fotos int;
begin
  select * into u from public.unidades where id = p_unidad and agencia_id = public.mi_agencia_id();
  if not found then return null; end if;

  select jsonb_build_object('catalogo', coalesce(sum(vistas_catalogo), 0), 'ficha', coalesce(sum(vistas_ficha), 0), 'whatsapp', coalesce(sum(clics_whatsapp), 0))
    into v_actual from public.unidad_stats_dia where unidad_id = u.id and dia > hoy - n;
  select jsonb_build_object('catalogo', coalesce(sum(vistas_catalogo), 0), 'ficha', coalesce(sum(vistas_ficha), 0), 'whatsapp', coalesce(sum(clics_whatsapp), 0))
    into v_previo from public.unidad_stats_dia where unidad_id = u.id and dia > hoy - 2 * n and dia <= hoy - n;

  select jsonb_agg(jsonb_build_object('dia', d.dia, 'catalogo', coalesce(s.vistas_catalogo, 0), 'ficha', coalesce(s.vistas_ficha, 0), 'whatsapp', coalesce(s.clics_whatsapp, 0)) order by d.dia)
    into v_serie
    from generate_series(hoy - n + 1, hoy, interval '1 day') as g(f)
    cross join lateral (select g.f::date as dia) d
    left join public.unidad_stats_dia s on s.unidad_id = u.id and s.dia = d.dia;

  with v as (
    select l.id, l.creado_en from public.leads l where l.agencia_id = u.agencia_id and l.unidad_id = u.id
    union
    select l.id, l.creado_en from public.lead_autos la join public.leads l on l.id = la.lead_id
     where la.agencia_id = u.agencia_id and la.unidad_id = u.id
  )
  select count(*) filter (where (creado_en at time zone 'America/Argentina/Buenos_Aires')::date > hoy - n),
         count(*) filter (where (creado_en at time zone 'America/Argentina/Buenos_Aires')::date > hoy - 2 * n
                            and (creado_en at time zone 'America/Argentina/Buenos_Aires')::date <= hoy - n)
    into v_cons, v_cons_prev from v;

  select count(*) into v_fotos from public.unidad_fotos where unidad_id = u.id;

  return jsonb_build_object(
    'dias', n, 'actual', v_actual, 'previo', v_previo, 'serie', v_serie,
    'consultas', v_cons, 'consultas_previo', v_cons_prev,
    'publicada', u.publicada, 'estado', u.estado, 'fotos', v_fotos,
    'dias_en_stock', greatest(0, floor(extract(epoch from (coalesce(u.vendida_en, now()) - u.creada_en)) / 86400))::int
  );
end;
$$;
revoke execute on function public.rendimiento_unidad(uuid, integer) from public, anon;
grant execute on function public.rendimiento_unidad(uuid, integer) to authenticated;

-- Lo que buscaron los visitantes y no encontraron.
create function public.busquedas_sin_resultado(p_dias integer default 30)
returns table (clave text, veces bigint)
language sql stable set search_path = public
as $$
  select b.clave, sum(b.veces)::bigint
    from public.tienda_busquedas_dia b
   where b.dia > (now() at time zone 'America/Argentina/Buenos_Aires')::date - greatest(least(p_dias, 365), 1)
   group by b.clave order by 2 desc, 1 limit 10;
$$;
revoke execute on function public.busquedas_sin_resultado(integer) from public, anon;
grant execute on function public.busquedas_sin_resultado(integer) to authenticated;

commit;
