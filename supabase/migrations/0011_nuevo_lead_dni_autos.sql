-- DNI opcional, varios autos por lead y "Nuevo lead" con la hoja de Registrar.
-- Se ejecuta UNA sola vez, después de 0010.
begin;

alter table public.clientes add column dni text check (dni is null or dni ~ '^[0-9]{6,9}$');

-- Otros autos que le interesan al cliente. El auto principal sigue en el lead.
create table public.lead_autos (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null references public.agencias (id) on delete cascade,
  lead_id uuid not null,
  marca text,
  modelo text,
  anio smallint check (anio between 1980 and 2035),
  creada_en timestamptz not null default now(),
  foreign key (lead_id, agencia_id) references public.leads (id, agencia_id) on delete cascade
);
create index lead_autos_lead_idx on public.lead_autos (lead_id);

alter table public.lead_autos enable row level security;
grant select, insert, update, delete on public.lead_autos to authenticated;

-- Igual que las tareas: se ve y se edita lo que se ve del lead.
create policy lead_autos_ver on public.lead_autos
  for select to authenticated
  using (agencia_id = public.mi_agencia_id() and exists (select 1 from public.leads l where l.id = lead_id));
create policy lead_autos_crear on public.lead_autos
  for insert to authenticated
  with check (agencia_id = public.mi_agencia_id() and exists (select 1 from public.leads l where l.id = lead_id));
create policy lead_autos_editar on public.lead_autos
  for update to authenticated
  using (agencia_id = public.mi_agencia_id() and exists (select 1 from public.leads l where l.id = lead_id))
  with check (agencia_id = public.mi_agencia_id());
create policy lead_autos_borrar on public.lead_autos
  for delete to authenticated
  using (agencia_id = public.mi_agencia_id() and exists (select 1 from public.leads l where l.id = lead_id));

create or replace function public.crear_lead(d jsonb)
returns uuid language plpgsql security definer set search_path = public
as $$
declare
  ag uuid := public.mi_agencia_id();
  v_nombre text := trim(coalesce(d->>'nombre', ''));
  v_tel text := trim(coalesce(d->>'telefono', ''));
  v_clave text := right(regexp_replace(coalesce(d->>'telefono', ''), '\D', '', 'g'), 10);
  v_nota text := nullif(trim(coalesce(d->>'nota', '')), '');
  v_usado boolean := coalesce((d->>'usado')::boolean, false);
  v_vendedor uuid := auth.uid();
  v_base boolean := coalesce((d->>'base_anterior')::boolean, false);
  v_cliente uuid;
  v_lead uuid := (d->>'agregar_a')::uuid;
  v_dni text := nullif(regexp_replace(coalesce(d->>'dni', ''), '\D', '', 'g'), '');
  v_auto jsonb;
begin
  if ag is null then
    raise exception 'Tu cuenta no tiene acceso';
  end if;

  -- Nueva consulta sobre un lead que ya está abierto.
  if v_lead is not null then
    update public.leads set ultima_interaccion = case when v_base then ultima_interaccion else now() end
     where id = v_lead and agencia_id = ag and etapa not in ('ganado', 'perdido');
    if not found then
      raise exception 'Ese lead ya no está abierto';
    end if;
    insert into public.actividades (agencia_id, lead_id, tipo, resultado, nota, por)
    values (ag, v_lead, 'Nota', case when v_base then 'Solo nota' else 'Nueva consulta' end,
            concat_ws('. ', case when v_base then 'Consulta anterior por ' else 'Nueva consulta por ' end || (d->>'origen'), v_nota),
            auth.uid());
    for v_auto in select * from jsonb_array_elements(coalesce(d->'autos', '[]'::jsonb)) loop
      insert into public.lead_autos (agencia_id, lead_id, marca, modelo, anio)
      values (ag, v_lead, nullif(trim(coalesce(v_auto->>'marca', '')), ''), nullif(trim(coalesce(v_auto->>'modelo', '')), ''),
              nullif(v_auto->>'anio', '')::smallint);
    end loop;
    return v_lead;
  end if;

  if v_nombre = '' or length(v_clave) < 7 then
    raise exception 'Faltan el nombre o un teléfono válido';
  end if;

  if public.soy_gerente() and d->>'vendedor' is not null then
    v_vendedor := (d->>'vendedor')::uuid;
    if not exists (select 1 from public.perfiles where id = v_vendedor and agencia_id = ag and activo) then
      raise exception 'Ese vendedor no está activo';
    end if;
  end if;

  select id into v_cliente from public.clientes where agencia_id = ag and telefono_clave = v_clave;
  if v_cliente is null then
    insert into public.clientes (agencia_id, nombre, telefono, email, dni)
    values (ag, v_nombre, v_tel, nullif(trim(coalesce(d->>'email', '')), ''), v_dni)
    returning id into v_cliente;
  elsif v_dni is not null then
    update public.clientes set dni = coalesce(dni, v_dni) where id = v_cliente;
  end if;

  insert into public.leads (agencia_id, cliente_id, vendedor_id, origen, primera_fuente,
                            marca, modelo, anio, presupuesto, forma_pago, entrega_usado, importado)
  values (ag, v_cliente, v_vendedor, d->>'origen', d->>'origen',
          nullif(trim(coalesce(d->>'marca', '')), ''), nullif(trim(coalesce(d->>'modelo', '')), ''),
          nullif(d->>'anio', '')::smallint, nullif(trim(coalesce(d->>'presupuesto', '')), ''),
          nullif(d->>'forma_pago', ''), v_usado, v_base)
  returning id into v_lead;

  insert into public.actividades (agencia_id, lead_id, tipo, resultado, nota, por)
  values (ag, v_lead, 'Nota', 'Solo nota', coalesce(v_nota, 'Lead cargado manualmente'), auth.uid());
  if not v_base then
    insert into public.tareas (agencia_id, lead_id, tipo, vence_en)
    values (ag, v_lead, 'Primer contacto', now() + interval '1 hour');
  end if;
  if v_usado then
    insert into public.eventos_score (agencia_id, lead_id, senal) values (ag, v_lead, 'usado');
  end if;
  for v_auto in select * from jsonb_array_elements(coalesce(d->'autos', '[]'::jsonb)) loop
    insert into public.lead_autos (agencia_id, lead_id, marca, modelo, anio)
    values (ag, v_lead, nullif(trim(coalesce(v_auto->>'marca', '')), ''), nullif(trim(coalesce(v_auto->>'modelo', '')), ''),
            nullif(v_auto->>'anio', '')::smallint);
  end loop;
  return v_lead;
end;
$$;


create or replace function public.registrar_actividad(d jsonb)
returns void language plpgsql set search_path = public
as $$
declare
  l public.leads;
  v_etapa text := d->>'etapa';
  v_credito text := d->>'credito';
  s text;
  a public.lead_autos;
begin
  select * into l from public.leads where id = (d->>'lead_id')::uuid for update;
  if not found then
    raise exception 'No tenés acceso a ese lead';
  end if;
  if l.etapa in ('ganado', 'perdido') then
    raise exception 'Ese lead ya está cerrado';
  end if;

  insert into public.actividades (agencia_id, lead_id, tipo, resultado, nota, por)
  values (l.agencia_id, l.id, d->>'via', d->>'resultado', d->>'nota', auth.uid());

  for s in select jsonb_array_elements_text(d->'senales') loop
    if (select count(*) from public.eventos_score where lead_id = l.id and senal = s)
       < (case when s = 'sinresp' then 3 else 1 end) then
      insert into public.eventos_score (agencia_id, lead_id, senal) values (l.agencia_id, l.id, s);
    end if;
  end loop;

  if v_credito is distinct from l.credito then
    insert into public.actividades (agencia_id, lead_id, tipo, resultado, nota, es_sistema, por)
    values (l.agencia_id, l.id, 'Cambio', 'Crédito', 'Crédito: ' || coalesce(d->>'credito_nombre', 'sin clasificar'), true, auth.uid());
  end if;
  if v_etapa <> l.etapa then
    insert into public.actividades (agencia_id, lead_id, tipo, resultado, nota, es_sistema, por)
    values (l.agencia_id, l.id, 'Cambio', 'Etapa', d->>'cambio_etapa', true, auth.uid());
  end if;

  if v_etapa = 'perdido' and d->>'motivo_perdida' is null then
    raise exception 'Falta el motivo de pérdida';
  end if;

  update public.leads
     set etapa = v_etapa, credito = v_credito, ultima_interaccion = now(),
         motivo_perdida = case when v_etapa = 'perdido' then d->>'motivo_perdida' end,
         cerrado_en = case when v_etapa in ('ganado', 'perdido') then now() end,
         primer_contacto_en = coalesce(primer_contacto_en, now())
   where id = l.id;

  -- Si compró uno de los otros autos, pasa a ser el principal y el anterior queda como otro auto.
  if v_etapa = 'ganado' and d->>'auto_vendido' is not null then
    select * into a from public.lead_autos where id = (d->>'auto_vendido')::uuid and lead_id = l.id;
    if found then
      update public.lead_autos set marca = l.marca, modelo = l.modelo, anio = l.anio where id = a.id;
      update public.leads set marca = a.marca, modelo = a.modelo, anio = a.anio where id = l.id;
    end if;
  end if;

  if d->>'tarea_hecha' is not null then
    update public.tareas set estado = 'completada'
     where id = (d->>'tarea_hecha')::uuid and lead_id = l.id and estado = 'pendiente';
  end if;
  -- Venta concretada o perdida: se cancela todo lo pendiente y no se agenda nada.
  if v_etapa in ('ganado', 'perdido') then
    update public.tareas set estado = 'cancelada' where lead_id = l.id and estado = 'pendiente';
  elsif d->>'proxima_vence' is not null then
    insert into public.tareas (agencia_id, lead_id, tipo, vence_en)
    values (l.agencia_id, l.id, d->>'proxima_tipo', (d->>'proxima_vence')::timestamptz);
  end if;
end;
$$;


-- Nuevo lead + registro en un solo paso: o se guarda todo o no se guarda nada.
-- Corre con los permisos del usuario; crear_lead ya valida todo lo suyo.
create function public.nuevo_lead(d jsonb)
returns uuid language plpgsql set search_path = public
as $$
declare
  v_lead uuid;
  v_registro jsonb := d->'registro';
  v_tarea uuid;
begin
  v_lead := public.crear_lead(d - 'registro');
  if v_registro is not null then
    -- La tarea automática de primer contacto se da por hecha con este registro.
    select id into v_tarea from public.tareas
     where lead_id = v_lead and tipo = 'Primer contacto' and estado = 'pendiente' limit 1;
    perform public.registrar_actividad(
      v_registro || jsonb_build_object('lead_id', v_lead, 'tarea_hecha', v_tarea));
  end if;
  return v_lead;
end;
$$;

revoke execute on function public.nuevo_lead(jsonb) from public, anon;
grant execute on function public.nuevo_lead(jsonb) to authenticated;

commit;
