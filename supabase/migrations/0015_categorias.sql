-- Categorías de vehículo: carrocería (hatchback, sedán, SUV…) y cantidad de puertas.
-- Son opcionales en la base para no romper las unidades ya cargadas; la app las pide en las nuevas.
begin;

alter table public.unidades add column carroceria text
  check (carroceria in ('hatchback', 'sedan', 'suv', 'pickup', 'utilitario', 'monovolumen', 'coupe', 'cabrio'));
alter table public.unidades add column puertas smallint check (puertas between 2 and 5);
create index unidades_carroceria_idx on public.unidades (agencia_id, carroceria);

-- La tienda pública también devuelve la categoría (el resto de la función queda igual).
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
      'id', u.id, 'tipo', u.tipo, 'marca', u.marca, 'modelo', u.modelo, 'version', u.version, 'anio', u.anio,
      'carroceria', u.carroceria, 'puertas', u.puertas, 'km', u.km, 'color', u.color, 'combustible', u.combustible, 'transmision', u.transmision,
      'precio', case when a.mostrar_precios then u.precio end,
      'moneda', u.moneda, 'estado', u.estado, 'descripcion', u.descripcion, 'creada_en', u.creada_en,
      'fotos', coalesce((select jsonb_agg(f.ruta order by f.orden) from public.unidad_fotos f where f.unidad_id = u.id), '[]'::jsonb)
    ) as x
    from public.unidades u
    where u.agencia_id = a.id and u.publicada and u.estado in ('disponible', 'reservada')
      and (p_unidad is null or u.id = p_unidad)
  ) t;

  return jsonb_build_object(
    'agencia', jsonb_build_object('nombre', a.nombre, 'whatsapp', a.whatsapp, 'mostrar_precios', a.mostrar_precios),
    'unidades', r
  );
end;
$$;

commit;
