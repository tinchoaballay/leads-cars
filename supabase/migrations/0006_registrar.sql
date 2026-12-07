-- "Registrar qué pasó". Se ejecuta UNA sola vez, después de 0005.
begin;

-- Sin "security definer": corre con los permisos del usuario, así valen las reglas de siempre.
-- Todo se guarda junto: o entra completo o no entra nada.
create function public.registrar_actividad(d jsonb)
returns void language plpgsql set search_path = public
as $$
declare
  l public.leads;
  v_etapa text := d->>'etapa';
  v_credito text := d->>'credito';
  s text;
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

revoke execute on function public.registrar_actividad(jsonb) from public, anon;
grant execute on function public.registrar_actividad(jsonb) to authenticated;

commit;
