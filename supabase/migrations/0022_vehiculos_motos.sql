-- Motos: el sistema pasa a manejar autos y motos (una misma agencia puede vender los dos).
-- Aditivo: todo lo que ya existe queda como "auto". El tipo de vehículo va POR UNIDAD.
--  · unidades.tipo_vehiculo ('auto' o 'moto', por defecto 'auto') y unidades.cilindrada (solo motos).
--  · unidades.carroceria pasa a ser la "categoría": para autos las de siempre y para motos
--    calle, naked, deportiva, scooter, enduro, cross, custom, touring, cuatriciclo y cargo.
--  · lead_intereses: tipo de vehículo y rango de cilindrada.
--  · Las oportunidades nunca cruzan tipos: a quien busca una moto no se le avisa de un auto.
--  · tienda_datos devuelve también el tipo y la cilindrada.
begin;

-- ===== unidades =====
alter table public.unidades add column tipo_vehiculo text not null default 'auto'
  check (tipo_vehiculo in ('auto', 'moto'));
alter table public.unidades add column cilindrada integer check (cilindrada between 20 and 3000);

-- La categoría ahora depende del tipo de vehículo (reemplaza el chequeo viejo de carrocería).
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.unidades'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%carroceria%'
  loop
    execute format('alter table public.unidades drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.unidades add constraint unidades_categoria_valida check (
  (tipo_vehiculo = 'auto' and cilindrada is null
     and (carroceria is null or carroceria in ('hatchback', 'sedan', 'suv', 'pickup', 'utilitario', 'monovolumen', 'coupe', 'cabrio')))
  or
  (tipo_vehiculo = 'moto' and puertas is null
     and (carroceria is null or carroceria in ('calle', 'naked', 'deportiva', 'scooter', 'enduro', 'cross', 'custom', 'touring', 'cuatriciclo', 'cargo')))
);
create index unidades_tipo_vehiculo_idx on public.unidades (agencia_id, tipo_vehiculo);

-- ===== lead_intereses =====
alter table public.lead_intereses add column tipo_vehiculo text not null default 'auto'
  check (tipo_vehiculo in ('auto', 'moto'));
alter table public.lead_intereses add column cilindrada_desde integer check (cilindrada_desde between 20 and 3000);
alter table public.lead_intereses add column cilindrada_hasta integer check (cilindrada_hasta between 20 and 3000);

-- La lista de categorías admite también las de moto.
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.lead_intereses'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%cardinality(carrocerias)%'
  loop
    execute format('alter table public.lead_intereses drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.lead_intereses add constraint lead_intereses_categorias_validas
  check (carrocerias is null or (
    cardinality(carrocerias) between 1 and 10
    and carrocerias <@ array['hatchback','sedan','suv','pickup','utilitario','monovolumen','coupe','cabrio',
                             'calle','naked','deportiva','scooter','enduro','cross','custom','touring','cuatriciclo','cargo']::text[]
  ));
alter table public.lead_intereses add constraint lead_intereses_cilindrada_orden
  check (cilindrada_desde is null or cilindrada_hasta is null or cilindrada_desde <= cilindrada_hasta);
-- Sigue sin poder estar vacío: el tipo de vehículo solo no alcanza (encajaría con todo).
alter table public.lead_intereses drop constraint lead_intereses_pide_algo;
alter table public.lead_intereses add constraint lead_intereses_pide_algo
  check (num_nonnulls(carrocerias, carroceria, anio_desde, anio_hasta, puertas, tipo, marca, transmision, combustible,
                      cilindrada_desde, cilindrada_hasta) > 0);

-- ===== cruce =====
create or replace function public.interes_encaja(i public.lead_intereses, u public.unidades)
returns boolean language sql immutable
as $$
  select i.tipo_vehiculo = u.tipo_vehiculo
     and (coalesce(i.carrocerias, case when i.carroceria is not null then array[i.carroceria] end) is null
          or u.carroceria = any (coalesce(i.carrocerias, array[i.carroceria])))
     and (i.puertas is null or i.puertas = u.puertas)
     and (i.cilindrada_desde is null or u.cilindrada >= i.cilindrada_desde)
     and (i.cilindrada_hasta is null or u.cilindrada <= i.cilindrada_hasta)
     and (i.tipo is null or i.tipo = u.tipo)
     and (i.marca is null or lower(trim(i.marca)) = lower(trim(u.marca)))
     and (i.transmision is null or i.transmision = u.transmision)
     and (i.combustible is null or i.combustible = u.combustible)
     and (i.anio_desde is null or u.anio >= i.anio_desde)
     and (i.anio_hasta is null or u.anio <= i.anio_hasta)
$$;

-- Al cargar o cambiar una unidad también se mira el tipo de vehículo y la cilindrada.
create or replace function public.unidad_buscar_oportunidades()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.estado <> 'disponible' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.estado = 'disponible'
     and (old.tipo_vehiculo, old.cilindrada, old.carroceria, old.puertas, old.anio, old.tipo, old.marca, old.transmision, old.combustible, old.precio, old.moneda)
         is not distinct from
         (new.tipo_vehiculo, new.cilindrada, new.carroceria, new.puertas, new.anio, new.tipo, new.marca, new.transmision, new.combustible, new.precio, new.moneda) then
    return new;
  end if;

  insert into public.oportunidades (agencia_id, lead_id, unidad_id, interes_id)
  select distinct on (l.id) new.agencia_id, l.id, new.id, i.id
    from public.leads l
    join public.lead_intereses i on i.lead_id = l.id and i.agencia_id = l.agencia_id
   where l.agencia_id = new.agencia_id
     and l.etapa not in ('ganado', 'perdido')
     and l.unidad_id is distinct from new.id
     and not exists (select 1 from public.lead_autos a where a.lead_id = l.id and a.unidad_id = new.id)
     and public.interes_encaja(i, new)
     and public.cabe_en_presupuesto(l, new)
   order by l.id, i.creada_en
  on conflict (lead_id, unidad_id) do nothing;
  return new;
end;
$$;

-- ===== tienda pública =====
create or replace function public.tienda_datos(p_slug text, p_unidad uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare
  a public.agencias;
  r jsonb;
begin
  select * into a from public.agencias where slug = lower(trim(coalesce(p_slug, '')));
  if not found or not public.agencia_con_acceso(a) then
    return null;
  end if;

  select coalesce(jsonb_agg(x order by x->>'creada_en' desc), '[]'::jsonb) into r
  from (
    select jsonb_build_object(
      'id', u.id, 'tipo', u.tipo, 'tipo_vehiculo', u.tipo_vehiculo, 'marca', u.marca, 'modelo', u.modelo, 'version', u.version, 'anio', u.anio,
      'carroceria', u.carroceria, 'puertas', u.puertas, 'cilindrada', u.cilindrada,
      'km', u.km, 'color', u.color, 'combustible', u.combustible, 'transmision', u.transmision,
      'precio', case when a.mostrar_precios then u.precio end,
      'moneda', u.moneda, 'estado', u.estado, 'descripcion', u.descripcion, 'creada_en', u.creada_en,
      'fotos', coalesce((select jsonb_agg(f.ruta order by f.orden) from public.unidad_fotos f where f.unidad_id = u.id), '[]'::jsonb)
    ) as x
    from public.unidades u
    where u.agencia_id = a.id and u.publicada and u.estado in ('disponible', 'reservada')
      and (p_unidad is null or u.id = p_unidad)
  ) t;

  return jsonb_build_object(
    'agencia', jsonb_build_object(
      'nombre', coalesce(a.nombre_comercial, a.nombre), 'whatsapp', a.whatsapp, 'mostrar_precios', a.mostrar_precios,
      'descripcion', a.descripcion, 'direccion', a.direccion, 'ciudad', a.ciudad, 'lat', a.lat, 'lng', a.lng,
      'horarios', a.horarios, 'instagram', a.instagram, 'facebook', a.facebook, 'google_url', a.google_url,
      'color', a.color_principal, 'logo', a.logo_ruta
    ),
    'unidades', r
  );
end;
$$;

commit;
