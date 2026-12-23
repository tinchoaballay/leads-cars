-- Al guardar lo que busca un lead, también se avisan las unidades que YA están en el stock y le encajan.
-- Para no llenar "Para hoy" cuando hay mucho stock, se crean avisos solo para las 3 unidades más nuevas;
-- la ficha del lead sigue mostrando todas las que le encajan.
begin;

create function public.interes_buscar_oportunidades()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  l public.leads;
begin
  select * into l from public.leads
   where id = new.lead_id and agencia_id = new.agencia_id and etapa not in ('ganado', 'perdido');
  if not found then
    return new;
  end if;

  insert into public.oportunidades (agencia_id, lead_id, unidad_id, interes_id)
  select new.agencia_id, l.id, u.id, new.id
    from public.unidades u
   where u.agencia_id = l.agencia_id
     and u.estado = 'disponible'
     and l.unidad_id is distinct from u.id
     and not exists (select 1 from public.lead_autos a where a.lead_id = l.id and a.unidad_id = u.id)
     and public.interes_encaja(new, u)
     and public.cabe_en_presupuesto(l, u)
   order by u.creada_en desc
   limit 3
  on conflict (lead_id, unidad_id) do nothing;
  return new;
end;
$$;
create trigger intereses_oportunidades after insert on public.lead_intereses
  for each row execute function public.interes_buscar_oportunidades();

commit;
