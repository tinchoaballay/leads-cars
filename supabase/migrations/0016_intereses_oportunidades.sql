-- Inteligencia comercial, paso B: lo que busca cada lead y las oportunidades.
--  · lead_intereses: "busca un hatchback de 2016 a 2020". Un lead puede tener varios.
--  · oportunidades: cuando entra una unidad que encaja con lo que busca un lead abierto.
-- Todo es aditivo: no cambia ninguna tabla ni función existente.
begin;

create table public.lead_intereses (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null default public.mi_agencia_id() references public.agencias (id) on delete cascade,
  lead_id uuid not null,
  carroceria text check (carroceria in ('hatchback', 'sedan', 'suv', 'pickup', 'utilitario', 'monovolumen', 'coupe', 'cabrio')),
  anio_desde smallint check (anio_desde between 1980 and 2035),
  anio_hasta smallint check (anio_hasta between 1980 and 2035),
  puertas smallint check (puertas between 2 and 5),
  tipo text check (tipo in ('usado', '0km')),
  marca text check (marca is null or length(trim(marca)) > 0),
  transmision text check (transmision in ('Manual', 'Automática')),
  combustible text check (combustible in ('Nafta', 'Diésel', 'GNC', 'Híbrido', 'Eléctrico')),
  creada_en timestamptz not null default now(),
  foreign key (lead_id, agencia_id) references public.leads (id, agencia_id) on delete cascade,
  check (anio_desde is null or anio_hasta is null or anio_desde <= anio_hasta),
  -- Tiene que pedir algo: un interés vacío encajaría con todo el stock.
  check (num_nonnulls(carroceria, anio_desde, anio_hasta, puertas, tipo, marca, transmision, combustible) > 0)
);
create index lead_intereses_lead_idx on public.lead_intereses (lead_id);

alter table public.lead_intereses enable row level security;
grant select, insert, update, delete on public.lead_intereses to authenticated;
create policy lead_intereses_ver on public.lead_intereses for select to authenticated
  using (agencia_id = public.mi_agencia_id() and exists (select 1 from public.leads l where l.id = lead_id));
create policy lead_intereses_crear on public.lead_intereses for insert to authenticated
  with check (agencia_id = public.mi_agencia_id() and exists (select 1 from public.leads l where l.id = lead_id));
create policy lead_intereses_editar on public.lead_intereses for update to authenticated
  using (agencia_id = public.mi_agencia_id() and exists (select 1 from public.leads l where l.id = lead_id))
  with check (agencia_id = public.mi_agencia_id());
create policy lead_intereses_borrar on public.lead_intereses for delete to authenticated
  using (agencia_id = public.mi_agencia_id() and exists (select 1 from public.leads l where l.id = lead_id));

-- ¿La unidad cumple lo que pide el interés? Lo que el interés no pide (vacío) da igual.
-- Si pide una carrocería y la unidad no tiene categoría cargada, no encaja.
create function public.interes_encaja(i public.lead_intereses, u public.unidades)
returns boolean language sql immutable
as $$
  select (i.carroceria is null or i.carroceria = u.carroceria)
     and (i.puertas is null or i.puertas = u.puertas)
     and (i.tipo is null or i.tipo = u.tipo)
     and (i.marca is null or lower(trim(i.marca)) = lower(trim(u.marca)))
     and (i.transmision is null or i.transmision = u.transmision)
     and (i.combustible is null or i.combustible = u.combustible)
     and (i.anio_desde is null or u.anio >= i.anio_desde)
     and (i.anio_hasta is null or u.anio <= i.anio_hasta)
$$;

-- El presupuesto solo descarta cuando se puede comparar: misma moneda y ambos datos cargados.
-- Se deja un 10 % de margen, porque el cliente suele estirar el presupuesto.
create function public.cabe_en_presupuesto(l public.leads, u public.unidades)
returns boolean language sql immutable
as $$
  select l.presupuesto_monto is null or l.presupuesto_moneda is null or u.precio is null
      or u.moneda <> l.presupuesto_moneda or u.precio <= l.presupuesto_monto * 1.10
$$;

create table public.oportunidades (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null references public.agencias (id) on delete cascade,
  lead_id uuid not null,
  unidad_id uuid not null,
  interes_id uuid references public.lead_intereses (id) on delete set null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'trabajada', 'descartada')),
  creada_en timestamptz not null default now(),
  resuelta_en timestamptz,
  foreign key (lead_id, agencia_id) references public.leads (id, agencia_id) on delete cascade,
  foreign key (unidad_id, agencia_id) references public.unidades (id, agencia_id) on delete cascade,
  -- Una sola oportunidad por lead y unidad: si la descartaron, no vuelve a aparecer.
  unique (lead_id, unidad_id)
);
create index oportunidades_agencia_idx on public.oportunidades (agencia_id, estado);

alter table public.oportunidades enable row level security;
-- La app solo las lee y cambia su estado; las crea el sistema.
grant select on public.oportunidades to authenticated;
grant update (estado) on public.oportunidades to authenticated;
create policy oportunidades_ver on public.oportunidades for select to authenticated
  using (agencia_id = public.mi_agencia_id() and exists (select 1 from public.leads l where l.id = lead_id));
create policy oportunidades_editar on public.oportunidades for update to authenticated
  using (agencia_id = public.mi_agencia_id() and exists (select 1 from public.leads l where l.id = lead_id))
  with check (agencia_id = public.mi_agencia_id());

create function public.oportunidad_resuelta()
returns trigger language plpgsql
as $$
begin
  if new.estado = 'pendiente' then
    new.resuelta_en := null;
  elsif old.estado = 'pendiente' then
    new.resuelta_en := now();
  end if;
  return new;
end;
$$;
create trigger oportunidad_resuelta before update on public.oportunidades
  for each row execute function public.oportunidad_resuelta();

-- Al cargar una unidad (o cambiar lo que la define), se buscan los leads abiertos a los que les encaja.
create function public.unidad_buscar_oportunidades()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.estado <> 'disponible' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.estado = 'disponible'
     and (old.carroceria, old.puertas, old.anio, old.tipo, old.marca, old.transmision, old.combustible, old.precio, old.moneda)
         is not distinct from
         (new.carroceria, new.puertas, new.anio, new.tipo, new.marca, new.transmision, new.combustible, new.precio, new.moneda) then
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
create trigger unidades_oportunidades after insert or update on public.unidades
  for each row execute function public.unidad_buscar_oportunidades();

-- Las unidades que hoy ya le encajan a un lead (la ficha lo muestra). Respeta lo que el usuario puede ver.
create function public.unidades_para_lead(p_lead uuid)
returns table (unidad_id uuid, interes_id uuid)
language sql stable security invoker set search_path = public
as $$
  select distinct on (u.id) u.id, i.id
    from public.leads l
    join public.lead_intereses i on i.lead_id = l.id and i.agencia_id = l.agencia_id
    join public.unidades u on u.agencia_id = l.agencia_id and u.estado = 'disponible'
   where l.id = p_lead
     and l.unidad_id is distinct from u.id
     and not exists (select 1 from public.lead_autos a where a.lead_id = l.id and a.unidad_id = u.id)
     and public.interes_encaja(i, u)
     and public.cabe_en_presupuesto(l, u)
   order by u.id, i.creada_en;
$$;
revoke execute on function public.unidades_para_lead(uuid) from public, anon;
grant execute on function public.unidades_para_lead(uuid) to authenticated;

commit;
