-- Paso 15: vincular leads con unidades de stock.
-- Cada lead (y cada "otro auto") puede apuntar a una unidad. Al reservar, vender o perder el lead,
-- el estado de la unidad se actualiza solo.
begin;

alter table public.leads add column unidad_id uuid;
alter table public.lead_autos add column unidad_id uuid;

-- La unidad tiene que ser de la misma agencia; si se borra la unidad, el lead queda con el texto libre.
alter table public.leads add constraint leads_unidad_fk
  foreign key (unidad_id, agencia_id) references public.unidades (id, agencia_id) on delete set null (unidad_id);
alter table public.lead_autos add constraint lead_autos_unidad_fk
  foreign key (unidad_id, agencia_id) references public.unidades (id, agencia_id) on delete set null (unidad_id);
create index leads_unidad_idx on public.leads (unidad_id) where unidad_id is not null;
create index lead_autos_unidad_idx on public.lead_autos (unidad_id) where unidad_id is not null;

-- Presupuesto estructurado (monto + moneda), para poder cruzarlo con los precios del stock.
-- La columna de texto "presupuesto" se mantiene (se muestra y se exporta) y se completa sola.
alter table public.leads add column presupuesto_monto numeric(14, 0) check (presupuesto_monto is null or presupuesto_monto >= 0);
alter table public.leads add column presupuesto_moneda text check (presupuesto_moneda in ('USD', 'ARS'));

-- Interpreta un texto como "USD 15.000" o "$ 8.500.000". Si no es claro (ej. "15 mil", "hasta 20"), no adivina.
create function public.leer_presupuesto(p text)
returns table (monto numeric, moneda text)
language plpgsql immutable
as $$
declare
  s text := lower(trim(coalesce(p, '')));
  r text;
  d text;
begin
  if s = '' then return; end if;
  r := regexp_replace(s, '(usd|u\$s|us\$|dolares|dólares|dolar|dólar|dls|ars|pesos|peso)', '', 'g');
  if r !~ '^[[:space:]$.,0-9]+$' then return; end if;
  r := regexp_replace(r, ',[0-9]{1,2}[[:space:]]*$', '');
  d := regexp_replace(r, '[^0-9]', '', 'g');
  if d = '' or length(d) > 12 then return; end if;
  monto := d::numeric;
  moneda := case when s ~ '(usd|u\$s|us\$|dolar|dólar|dls)' then 'USD'
                 when s ~ '(\$|peso|ars)' then 'ARS' end;
  return next;
end;
$$;

-- Texto de presupuesto para mostrar: "USD 15.000".
create function public.texto_presupuesto(p_monto numeric, p_moneda text)
returns text language sql immutable
as $$
  select case when p_monto is null then null
         else coalesce(case p_moneda when 'USD' then 'USD ' when 'ARS' then '$ ' end, '')
              || replace(to_char(p_monto, 'FM999,999,999,999,999'), ',', '.') end
$$;

-- Los leads que ya existen se completan cuando el texto se entiende con claridad.
update public.leads l
   set presupuesto_monto = x.monto, presupuesto_moneda = x.moneda
  from (select id, (public.leer_presupuesto(presupuesto)).* from public.leads where presupuesto is not null) x
 where l.id = x.id and x.monto is not null;

-- Sincroniza el estado de la unidad principal del lead con la etapa del lead.
--  · pasa a "reservado"            → unidad reservada (si estaba disponible)
--  · pasa a "ganado"               → unidad vendida
--  · sale de "reservado" a otra    → unidad disponible, salvo que otro lead la tenga reservada
create function public.sincronizar_unidad(p_lead uuid, p_anterior text, p_etapa text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  l public.leads;
begin
  select * into l from public.leads
   where id = p_lead and agencia_id = public.mi_agencia_id()
     and (public.soy_gerente() or vendedor_id = auth.uid());
  if not found or l.unidad_id is null then
    return;
  end if;

  if p_etapa = 'ganado' then
    update public.unidades set estado = 'vendida' where id = l.unidad_id and estado <> 'vendida';
    -- Si había reservado otra unidad y terminó comprando una distinta, la otra vuelve a estar disponible.
    if p_anterior = 'reservado' then
      update public.unidades u set estado = 'disponible'
       where u.estado = 'reservada'
         and u.id in (select a.unidad_id from public.lead_autos a where a.lead_id = l.id and a.unidad_id is not null)
         and not exists (select 1 from public.leads o where o.unidad_id = u.id and o.id <> l.id and o.etapa = 'reservado');
    end if;
  elsif p_etapa = 'reservado' then
    update public.unidades set estado = 'reservada' where id = l.unidad_id and estado = 'disponible';
  elsif p_anterior = 'reservado' and p_etapa <> 'reservado' then
    if not exists (select 1 from public.leads o
                    where o.unidad_id = l.unidad_id and o.id <> l.id and o.etapa = 'reservado') then
      update public.unidades set estado = 'disponible' where id = l.unidad_id and estado = 'reservada';
    end if;
  end if;
end;
$$;
revoke execute on function public.leer_presupuesto(text) from public, anon;
revoke execute on function public.texto_presupuesto(numeric, text) from public, anon;
grant execute on function public.leer_presupuesto(text), public.texto_presupuesto(numeric, text) to authenticated;
revoke execute on function public.sincronizar_unidad(uuid, text, text) from public, anon;
grant execute on function public.sincronizar_unidad(uuid, text, text) to authenticated;

-- Cuántos leads preguntaron por cada unidad (como auto principal o como otro auto) y cuántos siguen abiertos.
create function public.consultas_por_unidad()
returns table (unidad_id uuid, total bigint, abiertas bigint)
language sql stable security definer set search_path = public
as $$
  with v as (
    select l.id as lead_id, l.unidad_id, l.etapa from public.leads l
     where l.agencia_id = public.mi_agencia_id() and l.unidad_id is not null
    union
    select la.lead_id, la.unidad_id, l.etapa from public.lead_autos la
      join public.leads l on l.id = la.lead_id
     where la.agencia_id = public.mi_agencia_id() and la.unidad_id is not null
  )
  select v.unidad_id, count(*), count(*) filter (where v.etapa not in ('ganado', 'perdido'))
    from v group by v.unidad_id;
$$;
revoke execute on function public.consultas_por_unidad() from public, anon;
grant execute on function public.consultas_por_unidad() to authenticated;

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
  v_pmonto numeric;
  v_pmoneda text;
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
      insert into public.lead_autos (agencia_id, lead_id, marca, modelo, anio, unidad_id)
      values (ag, v_lead, nullif(trim(coalesce(v_auto->>'marca', '')), ''), nullif(trim(coalesce(v_auto->>'modelo', '')), ''),
              nullif(v_auto->>'anio', '')::smallint, nullif(v_auto->>'unidad_id', '')::uuid);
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

  -- Presupuesto: si viene estructurado se usa; si viene como texto (ej. importación), se intenta interpretar.
  if nullif(d->>'presupuesto_monto', '') is not null then
    v_pmonto := (d->>'presupuesto_monto')::numeric;
    v_pmoneda := nullif(d->>'presupuesto_moneda', '');
  else
    select r.monto, r.moneda into v_pmonto, v_pmoneda from public.leer_presupuesto(d->>'presupuesto') r;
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
                            marca, modelo, anio, unidad_id, presupuesto, presupuesto_monto, presupuesto_moneda, forma_pago, entrega_usado, importado)
  values (ag, v_cliente, v_vendedor, d->>'origen', d->>'origen',
          nullif(trim(coalesce(d->>'marca', '')), ''), nullif(trim(coalesce(d->>'modelo', '')), ''),
          nullif(d->>'anio', '')::smallint, nullif(d->>'unidad_id', '')::uuid,
          coalesce(public.texto_presupuesto(v_pmonto, v_pmoneda), nullif(trim(coalesce(d->>'presupuesto', '')), '')),
          v_pmonto, v_pmoneda,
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
    insert into public.lead_autos (agencia_id, lead_id, marca, modelo, anio, unidad_id)
    values (ag, v_lead, nullif(trim(coalesce(v_auto->>'marca', '')), ''), nullif(trim(coalesce(v_auto->>'modelo', '')), ''),
            nullif(v_auto->>'anio', '')::smallint, nullif(v_auto->>'unidad_id', '')::uuid);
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
      update public.lead_autos set marca = l.marca, modelo = l.modelo, anio = l.anio, unidad_id = l.unidad_id where id = a.id;
      update public.leads set marca = a.marca, modelo = a.modelo, anio = a.anio, unidad_id = a.unidad_id where id = l.id;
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

  perform public.sincronizar_unidad(l.id, l.etapa, v_etapa);
end;
$$;

create or replace function public.editar_lead(d jsonb)
returns void language plpgsql set search_path = public
as $$
declare
  l public.leads;
  v_que text := d->>'que';
  v_valor text := d->>'valor';
  v_motivo text := nullif(trim(coalesce(d->>'motivo', '')), '');
  v_historial text := d->>'historial';
begin
  select * into l from public.leads where id = (d->>'lead_id')::uuid for update;
  if not found then
    raise exception 'No tenés acceso a ese lead';
  end if;

  if v_que = 'etapa' then
    if v_valor = 'perdido' and v_motivo is null then
      raise exception 'Falta el motivo de pérdida';
    end if;
    update public.leads
       set etapa = v_valor,
           motivo_perdida = case when v_valor = 'perdido' then v_motivo end,
           cerrado_en = case when v_valor in ('ganado', 'perdido') then now() end
     where id = l.id;
    if v_valor in ('ganado', 'perdido') then
      update public.tareas set estado = 'cancelada' where lead_id = l.id and estado = 'pendiente';
    end if;
    perform public.sincronizar_unidad(l.id, l.etapa, v_valor);
    if v_valor = 'visita' and not exists (select 1 from public.eventos_score where lead_id = l.id and senal = 'agendo') then
      insert into public.eventos_score (agencia_id, lead_id, senal) values (l.agencia_id, l.id, 'agendo');
    end if;
  elsif v_que = 'credito' then
    update public.leads set credito = v_valor where id = l.id;
  elsif v_que = 'auto' then
    update public.leads
       set marca = nullif(trim(coalesce(d->>'marca', '')), ''),
           modelo = nullif(trim(coalesce(d->>'modelo', '')), ''),
           anio = nullif(d->>'anio', '')::smallint,
           unidad_id = nullif(d->>'unidad_id', '')::uuid
     where id = l.id;
  elsif v_que = 'presupuesto' then
    update public.leads
       set presupuesto_monto = nullif(d->>'monto', '')::numeric,
           presupuesto_moneda = case when nullif(d->>'monto', '') is null then null else nullif(d->>'moneda', '') end,
           presupuesto = public.texto_presupuesto(nullif(d->>'monto', '')::numeric, nullif(d->>'moneda', ''))
     where id = l.id;
  elsif v_que = 'temperatura' then
    if v_valor is not null and v_motivo is null then
      raise exception 'Escribí el motivo del cambio manual';
    end if;
    update public.leads
       set temperatura_manual = v_valor,
           temperatura_manual_motivo = case when v_valor is not null then v_motivo end,
           temperatura_manual_por = case when v_valor is not null then auth.uid() end,
           temperatura_manual_en = case when v_valor is not null then now() end
     where id = l.id;
  else
    raise exception 'Cambio desconocido';
  end if;

  if v_historial is not null then
    insert into public.actividades (agencia_id, lead_id, tipo, resultado, nota, es_sistema, por)
    values (l.agencia_id, l.id, 'Cambio', initcap(v_que), v_historial, true, auth.uid());
  end if;
end;
$$;

commit;
