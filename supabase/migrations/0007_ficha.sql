-- Cambios desde la ficha del lead. Se ejecuta UNA sola vez, después de 0006.
begin;

-- Corre con los permisos del usuario (valen las reglas de siempre) y deja registro en el historial.
create function public.editar_lead(d jsonb)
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
    if v_valor = 'visita' and not exists (select 1 from public.eventos_score where lead_id = l.id and senal = 'agendo') then
      insert into public.eventos_score (agencia_id, lead_id, senal) values (l.agencia_id, l.id, 'agendo');
    end if;
  elsif v_que = 'credito' then
    update public.leads set credito = v_valor where id = l.id;
  elsif v_que = 'auto' then
    update public.leads
       set marca = nullif(trim(coalesce(d->>'marca', '')), ''),
           modelo = nullif(trim(coalesce(d->>'modelo', '')), ''),
           anio = nullif(d->>'anio', '')::smallint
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

revoke execute on function public.editar_lead(jsonb) from public, anon;
grant execute on function public.editar_lead(jsonb) to authenticated;

commit;
