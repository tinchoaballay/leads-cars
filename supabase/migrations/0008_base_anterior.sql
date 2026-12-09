-- Importar la base anterior sin tareas urgentes. Se ejecuta UNA sola vez, después de 0007.
begin;

alter table public.leads add column importado boolean not null default false;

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
    insert into public.clientes (agencia_id, nombre, telefono, email)
    values (ag, v_nombre, v_tel, nullif(trim(coalesce(d->>'email', '')), ''))
    returning id into v_cliente;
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
  return v_lead;
end;
$$;

commit;
