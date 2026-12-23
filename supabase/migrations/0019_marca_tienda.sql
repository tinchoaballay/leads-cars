-- Tienda personalizable: logo, color, descripción, ubicación, horarios y redes de cada agencia.
-- Aditivo: solo agrega columnas a `agencias`, un espacio de almacenamiento para logos y una función de
-- guardado (solo gerente). `tienda_datos` devuelve además estos datos. Nada de lo existente cambia.
begin;

alter table public.agencias
  add column nombre_comercial text check (nombre_comercial is null or length(nombre_comercial) between 2 and 60),
  add column descripcion text check (descripcion is null or length(descripcion) <= 400),
  add column direccion text check (direccion is null or length(direccion) <= 150),
  add column ciudad text check (ciudad is null or length(ciudad) <= 60),
  add column lat numeric(9, 6) check (lat between -90 and 90),
  add column lng numeric(9, 6) check (lng between -180 and 180),
  add column horarios text check (horarios is null or length(horarios) <= 200),
  add column instagram text check (instagram is null or instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  add column facebook text check (facebook is null or facebook ~ '^[A-Za-z0-9.\-]{3,60}$'),
  add column google_url text check (google_url is null or (length(google_url) <= 300
    and google_url ~ '^https://([a-z0-9-]+\.)*(google\.com(\.ar)?|goo\.gl|g\.page|g\.co|share\.google)(/|$)')),
  add column color_principal text check (color_principal is null or color_principal ~ '^#[0-9a-f]{6}$'),
  add column logo_ruta text check (logo_ruta is null or length(logo_ruta) <= 200),
  add constraint agencias_ubicacion_completa check ((lat is null) = (lng is null));

-- Logos: carpeta pública (se muestran en la tienda), cada agencia escribe solo en la suya y solo el gerente.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('marcas', 'marcas', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy marcas_ver on storage.objects
  for select to authenticated
  using (bucket_id = 'marcas' and (storage.foldername(name))[1] = public.mi_agencia_id()::text);
create policy marcas_subir on storage.objects
  for insert to authenticated
  with check (bucket_id = 'marcas' and (storage.foldername(name))[1] = public.mi_agencia_id()::text and public.soy_gerente());
create policy marcas_cambiar on storage.objects
  for update to authenticated
  using (bucket_id = 'marcas' and (storage.foldername(name))[1] = public.mi_agencia_id()::text and public.soy_gerente());
create policy marcas_quitar on storage.objects
  for delete to authenticated
  using (bucket_id = 'marcas' and (storage.foldername(name))[1] = public.mi_agencia_id()::text and public.soy_gerente());

-- El gerente guarda toda la identidad de una vez. Lo que llega vacío se borra (así también "restablecer").
create function public.guardar_marca(
  p_nombre_comercial text, p_descripcion text, p_direccion text, p_ciudad text, p_lat numeric, p_lng numeric,
  p_horarios text, p_instagram text, p_facebook text, p_google_url text, p_color text, p_logo_ruta text
) returns void language plpgsql security definer set search_path = public
as $$
declare
  ag uuid := public.mi_agencia_id();
  v_logo text := nullif(trim(coalesce(p_logo_ruta, '')), '');
begin
  if ag is null or not public.soy_gerente() then
    raise exception 'Solo el gerente puede personalizar la tienda';
  end if;
  if v_logo is not null and (storage.foldername(v_logo))[1] is distinct from ag::text then
    raise exception 'El logo no es de tu agencia';
  end if;
  if (p_lat is null) <> (p_lng is null) then
    raise exception 'La ubicación necesita latitud y longitud';
  end if;
  update public.agencias set
    nombre_comercial = nullif(trim(coalesce(p_nombre_comercial, '')), ''),
    descripcion = nullif(trim(coalesce(p_descripcion, '')), ''),
    direccion = nullif(trim(coalesce(p_direccion, '')), ''),
    ciudad = nullif(trim(coalesce(p_ciudad, '')), ''),
    lat = p_lat, lng = p_lng,
    horarios = nullif(trim(coalesce(p_horarios, '')), ''),
    instagram = nullif(trim(coalesce(p_instagram, '')), ''),
    facebook = nullif(trim(coalesce(p_facebook, '')), ''),
    google_url = nullif(trim(coalesce(p_google_url, '')), ''),
    color_principal = nullif(lower(trim(coalesce(p_color, ''))), ''),
    logo_ruta = v_logo
  where id = ag;
end;
$$;
revoke execute on function public.guardar_marca(text, text, text, text, numeric, numeric, text, text, text, text, text, text) from public, anon;
grant execute on function public.guardar_marca(text, text, text, text, numeric, numeric, text, text, text, text, text, text) to authenticated;

-- Lo que ve el público: igual que antes, más la identidad de la agencia.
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
