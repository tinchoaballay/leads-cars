-- Un lead puede buscar varios tipos de carrocería ("hatchback o sedán").
-- Aditivo: se agrega lead_intereses.carrocerias (lista). La columna vieja `carroceria` se conserva
-- pero la app ya no la usa; los intereses existentes se copian a la lista.
begin;

alter table public.lead_intereses add column carrocerias text[]
  check (carrocerias is null or (
    cardinality(carrocerias) between 1 and 8
    and carrocerias <@ array['hatchback','sedan','suv','pickup','utilitario','monovolumen','coupe','cabrio']::text[]
  ));

update public.lead_intereses set carrocerias = array[carroceria] where carroceria is not null;

-- La regla "tiene que pedir algo" ahora también cuenta la lista nueva.
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.lead_intereses'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%num_nonnulls%'
  loop
    execute format('alter table public.lead_intereses drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.lead_intereses add constraint lead_intereses_pide_algo
  check (num_nonnulls(carrocerias, carroceria, anio_desde, anio_hasta, puertas, tipo, marca, transmision, combustible) > 0);

-- Encaja si la carrocería de la unidad es una de las pedidas.
create or replace function public.interes_encaja(i public.lead_intereses, u public.unidades)
returns boolean language sql immutable
as $$
  select (coalesce(i.carrocerias, case when i.carroceria is not null then array[i.carroceria] end) is null
          or u.carroceria = any (coalesce(i.carrocerias, array[i.carroceria])))
     and (i.puertas is null or i.puertas = u.puertas)
     and (i.tipo is null or i.tipo = u.tipo)
     and (i.marca is null or lower(trim(i.marca)) = lower(trim(u.marca)))
     and (i.transmision is null or i.transmision = u.transmision)
     and (i.combustible is null or i.combustible = u.combustible)
     and (i.anio_desde is null or u.anio >= i.anio_desde)
     and (i.anio_hasta is null or u.anio <= i.anio_hasta)
$$;

commit;
