-- Carga de leads con detección de duplicados. Se ejecuta UNA sola vez, después de 0004.
begin;

-- Un vendedor no ve los leads de otros: esta función devuelve solo lo mínimo para avisarle.
create function public.buscar_duplicado(p_telefono text)
returns table (cliente text, telefono text, lead_id uuid, auto text, etapa text, vendedor text)
language sql stable security definer set search_path = public
as $$
  select c.nombre, c.telefono, l.id,
         nullif(concat_ws(' ', l.marca, l.modelo, l.anio::text), ''), l.etapa, p.nombre
  from public.clientes c
  left join lateral (
    select * from public.leads x
    where x.cliente_id = c.id and x.etapa not in ('ganado', 'perdido')
    order by x.creado_en desc limit 1
  ) l on true
  left join public.perfiles p on p.id = l.vendedor_id
  where c.agencia_id = public.mi_agencia_id()
    and length(c.telefono_clave) >= 7
    and c.telefono_clave = right(regexp_replace(p_telefono, '\D', '', 'g'), 10)
$$;

-- Guarda todo junto (cliente, lead, nota y tarea): o se guarda completo o no se guarda nada.
create function public.crear_lead(d jsonb)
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
  v_cliente uuid;
  v_lead uuid := (d->>'agregar_a')::uuid;
begin
  if ag is null then
    raise exception 'Tu cuenta no tiene acceso';
  end if;

  -- Nueva consulta sobre un lead que ya está abierto.
  if v_lead is not null then
    update public.leads set ultima_interaccion = now()
     where id = v_lead and agencia_id = ag and etapa not in ('ganado', 'perdido');
    if not found then
      raise exception 'Ese lead ya no está abierto';
    end if;
    insert into public.actividades (agencia_id, lead_id, tipo, resultado, nota, por)
    values (ag, v_lead, 'Nota', 'Nueva consulta',
            concat_ws('. ', 'Nueva consulta por ' || (d->>'origen'), v_nota), auth.uid());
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
                            marca, modelo, anio, presupuesto, forma_pago, entrega_usado)
  values (ag, v_cliente, v_vendedor, d->>'origen', d->>'origen',
          nullif(trim(coalesce(d->>'marca', '')), ''), nullif(trim(coalesce(d->>'modelo', '')), ''),
          nullif(d->>'anio', '')::smallint, nullif(trim(coalesce(d->>'presupuesto', '')), ''),
          nullif(d->>'forma_pago', ''), v_usado)
  returning id into v_lead;

  insert into public.actividades (agencia_id, lead_id, tipo, resultado, nota, por)
  values (ag, v_lead, 'Nota', 'Solo nota', coalesce(v_nota, 'Lead cargado manualmente'), auth.uid());
  insert into public.tareas (agencia_id, lead_id, tipo, vence_en)
  values (ag, v_lead, 'Primer contacto', now() + interval '1 hour');
  if v_usado then
    insert into public.eventos_score (agencia_id, lead_id, senal) values (ag, v_lead, 'usado');
  end if;
  return v_lead;
end;
$$;

revoke execute on function public.buscar_duplicado(text), public.crear_lead(jsonb) from public, anon;
grant execute on function public.buscar_duplicado(text), public.crear_lead(jsonb) to authenticated;

commit;
