-- Stock de unidades (usados y 0 km) con fotos. Se ejecuta UNA sola vez, después de 0011.
begin;

create table public.unidades (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null references public.agencias (id) on delete cascade,
  tipo text not null check (tipo in ('usado', '0km')),
  marca text not null check (length(trim(marca)) > 0),
  modelo text not null check (length(trim(modelo)) > 0),
  version text not null check (length(trim(version)) > 0),
  anio smallint not null check (anio between 1980 and 2035),
  km integer check (km >= 0),
  color text not null check (color in ('blanco', 'negro', 'gris', 'plata', 'rojo', 'azul', 'verde',
                                       'amarillo', 'naranja', 'bordo', 'beige', 'otro')),
  combustible text check (combustible in ('Nafta', 'Diésel', 'GNC', 'Híbrido', 'Eléctrico')),
  transmision text check (transmision in ('Manual', 'Automática')),
  precio numeric(14, 2) check (precio >= 0),
  moneda text not null default 'USD' check (moneda in ('USD', 'ARS')),
  descripcion text,
  estado text not null default 'disponible' check (estado in ('disponible', 'reservada', 'vendida')),
  publicada boolean not null default false,
  creada_por uuid default auth.uid(),
  creada_en timestamptz not null default now(),
  vendida_en timestamptz,
  -- Un usado siempre lleva kilometraje.
  check (tipo = '0km' or km is not null),
  unique (id, agencia_id)
);
create index unidades_agencia_idx on public.unidades (agencia_id, estado);

-- La fecha de venta se completa sola al cambiar el estado.
create function public.unidades_fecha_venta()
returns trigger language plpgsql
as $$
begin
  if new.estado = 'vendida' and (tg_op = 'INSERT' or old.estado is distinct from 'vendida') then
    new.vendida_en := now();
  elsif new.estado <> 'vendida' then
    new.vendida_en := null;
  end if;
  return new;
end;
$$;
create trigger unidades_fecha_venta before insert or update on public.unidades
  for each row execute function public.unidades_fecha_venta();

create table public.unidad_fotos (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null references public.agencias (id) on delete cascade,
  unidad_id uuid not null,
  ruta text not null,
  orden integer not null default 0,
  foreign key (unidad_id, agencia_id) references public.unidades (id, agencia_id) on delete cascade
);
create index unidad_fotos_unidad_idx on public.unidad_fotos (unidad_id, orden);

alter table public.unidades enable row level security;
alter table public.unidad_fotos enable row level security;
grant select, insert, update, delete on public.unidades to authenticated;
grant select, insert, update, delete on public.unidad_fotos to authenticated;

-- Todo el equipo de la agencia carga y edita; solo el gerente borra unidades.
create policy unidades_ver on public.unidades
  for select to authenticated using (agencia_id = public.mi_agencia_id());
create policy unidades_crear on public.unidades
  for insert to authenticated with check (agencia_id = public.mi_agencia_id());
create policy unidades_editar on public.unidades
  for update to authenticated using (agencia_id = public.mi_agencia_id())
  with check (agencia_id = public.mi_agencia_id());
create policy unidades_borrar on public.unidades
  for delete to authenticated using (agencia_id = public.mi_agencia_id() and public.soy_gerente());

create policy unidad_fotos_ver on public.unidad_fotos
  for select to authenticated using (agencia_id = public.mi_agencia_id());
create policy unidad_fotos_crear on public.unidad_fotos
  for insert to authenticated with check (agencia_id = public.mi_agencia_id());
create policy unidad_fotos_editar on public.unidad_fotos
  for update to authenticated using (agencia_id = public.mi_agencia_id())
  with check (agencia_id = public.mi_agencia_id());
create policy unidad_fotos_borrar on public.unidad_fotos
  for delete to authenticated using (agencia_id = public.mi_agencia_id());

-- Fotos: carpeta pública (las fotos de un auto en venta se van a mostrar en la tienda),
-- pero cada agencia solo puede escribir en su propia carpeta.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('unidades', 'unidades', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy unidades_fotos_ver on storage.objects
  for select to authenticated
  using (bucket_id = 'unidades' and (storage.foldername(name))[1] = public.mi_agencia_id()::text);
create policy unidades_fotos_subir on storage.objects
  for insert to authenticated
  with check (bucket_id = 'unidades' and (storage.foldername(name))[1] = public.mi_agencia_id()::text);
create policy unidades_fotos_cambiar on storage.objects
  for update to authenticated
  using (bucket_id = 'unidades' and (storage.foldername(name))[1] = public.mi_agencia_id()::text);
create policy unidades_fotos_quitar on storage.objects
  for delete to authenticated
  using (bucket_id = 'unidades' and (storage.foldername(name))[1] = public.mi_agencia_id()::text);

commit;
