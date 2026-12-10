-- Datos de ejemplo y "Empezar de cero" (solo gerente). Se ejecuta UNA sola vez, después de 0008.
begin;

alter table public.clientes add column es_ejemplo boolean not null default false;
alter table public.leads add column es_ejemplo boolean not null default false;

-- Cuántos datos tiene la agencia.
create function public.contar_datos()
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare ag uuid := public.mi_agencia_id();
begin
  if ag is null or not public.soy_gerente() then
    raise exception 'Solo el gerente puede ver esto';
  end if;
  return jsonb_build_object(
    'leads', (select count(*) from public.leads where agencia_id = ag),
    'clientes', (select count(*) from public.clientes where agencia_id = ag),
    'ejemplo', (select count(*) from public.leads where agencia_id = ag and es_ejemplo));
end;
$$;

-- Crea 12 leads genéricos, marcados como ejemplo.
create function public.cargar_datos_ejemplo()
returns integer language plpgsql security definer set search_path = public
as $$
declare
  ag uuid := public.mi_agencia_id();
  yo uuid := auth.uid();
  f record;
  v_cliente uuid;
  v_lead uuid;
  v_creado timestamptz;
  v_cerrado boolean;
  v_total integer := 0;
begin
  if ag is null or not public.soy_gerente() then
    raise exception 'Solo el gerente puede cargar datos de ejemplo';
  end if;
  if exists (select 1 from public.leads where agencia_id = ag and es_ejemplo) then
    raise exception 'Ya hay datos de ejemplo cargados';
  end if;

  for f in
    select * from (values
      -- nombre, teléfono, origen, marca, modelo, año, pago, etapa, crédito, días atrás, tarea, horas hasta la tarea, usado
      ('Juan Pérez (ejemplo)',     '1155550101', 'WhatsApp',        'Toyota',     'Corolla', 2021, 'Financiado', 'nuevo',       'porevaluar', 0, 'Primer contacto',    1,    false),
      ('María Gómez (ejemplo)',    '1155550102', 'Instagram',       'Volkswagen', 'Polo',    2022, 'Contado',    'contactado',  'noneeds',    1, 'Llamar',             -5,   false),
      ('Carlos Díaz (ejemplo)',    '1155550103', 'Mercado Libre',   'Ford',       'Ranger',  2020, 'Mixto',      'calificado',  'financiera', 3, 'Enviar cotización',  2,    true),
      ('Laura Sosa (ejemplo)',     '1155550104', 'Web propia',      'Fiat',       'Cronos',  2023, 'Financiado', 'visita',      'propio',     4, 'Coordinar visita',   24,   false),
      ('Pedro Ruiz (ejemplo)',     '1155550105', 'Referido',        'Chevrolet',  'Onix',    2019, 'Contado',    'cotizacion',  'noneeds',    6, 'Volver a contactar', -30,  true),
      ('Ana López (ejemplo)',      '1155550106', 'Salón de ventas', 'Renault',    'Sandero', 2022, 'Financiado', 'negociacion', 'financiera', 8, 'Llamar',             3,    false),
      ('Diego Torres (ejemplo)',   '1155550107', 'Facebook',        'Peugeot',    '208',     2021, 'Mixto',      'reservado',   'propio',     10, 'Pedir documentación', 48,  true),
      ('Sofía Ramos (ejemplo)',    '1155550108', 'WhatsApp',        'Honda',      'HR-V',    2023, 'Contado',    'ganado',      'noneeds',    14, null,                 0,    false),
      ('Martín Vega (ejemplo)',    '1155550109', 'Google',          'Nissan',     'Kicks',   2022, 'Financiado', 'perdido',     'no',         12, null,                 0,    false),
      ('Julia Castro (ejemplo)',   '1155550110', 'Teléfono',        'Jeep',       'Renegade',2021, 'Contado',    'nuevo',       null,         0, 'Primer contacto',    -2,   false),
      ('Pablo Ríos (ejemplo)',     '1155550111', 'Instagram',       'Hyundai',    'Creta',   2023, 'Financiado', 'contactado',  'porevaluar', 2, 'Llamar',             5,    false),
      ('Elena Mora (ejemplo)',     '1155550112', 'Otro',            'Citroën',    'C3',      2020, 'Contado',    'calificado',  'noneeds',    5, 'Enviar cotización',  26,   false)
    ) as t(nombre, tel, origen, marca, modelo, anio, pago, etapa, credito, dias, tarea, horas, usado)
  loop
    -- Si el teléfono ya existe en la agencia, se saltea: nunca se mezcla con datos reales.
    continue when exists (
      select 1 from public.clientes where agencia_id = ag and telefono_clave = right(f.tel, 10));

    insert into public.clientes (agencia_id, nombre, telefono, es_ejemplo)
    values (ag, f.nombre, f.tel, true) returning id into v_cliente;

    v_creado := now() - make_interval(days => f.dias);
    v_cerrado := f.etapa in ('ganado', 'perdido');

    insert into public.leads (agencia_id, cliente_id, vendedor_id, origen, primera_fuente, marca, modelo, anio,
                              forma_pago, entrega_usado, etapa, credito, motivo_perdida, creado_en,
                              ultima_interaccion, primer_contacto_en, cerrado_en, es_ejemplo)
    values (ag, v_cliente, yo, f.origen, f.origen, f.marca, f.modelo, f.anio, f.pago, f.usado, f.etapa, f.credito,
            case when f.etapa = 'perdido' then 'Precio' end, v_creado,
            case when f.dias > 0 then now() - make_interval(days => greatest(f.dias - 2, 0)) else now() end,
            case when f.etapa <> 'nuevo' then v_creado + interval '30 minutes' end,
            case when v_cerrado then now() - make_interval(days => greatest(f.dias - 2, 0)) end,
            true)
    returning id into v_lead;

    insert into public.actividades (agencia_id, lead_id, tipo, resultado, nota, por, creada_en)
    values (ag, v_lead, 'Nota', 'Solo nota', 'Lead de ejemplo', yo, v_creado);

    if f.tarea is not null then
      insert into public.tareas (agencia_id, lead_id, tipo, vence_en)
      values (ag, v_lead, f.tarea, now() + make_interval(hours => f.horas));
    end if;
    if f.usado then
      insert into public.eventos_score (agencia_id, lead_id, senal) values (ag, v_lead, 'usado');
    end if;
    v_total := v_total + 1;
  end loop;
  return v_total;
end;
$$;

-- Borra solo lo marcado como ejemplo. Un cliente se conserva si ya tiene un lead real.
create function public.borrar_datos_ejemplo()
returns integer language plpgsql security definer set search_path = public
as $$
declare
  ag uuid := public.mi_agencia_id();
  v_borrados integer;
begin
  if ag is null or not public.soy_gerente() then
    raise exception 'Solo el gerente puede borrar datos de ejemplo';
  end if;
  delete from public.leads where agencia_id = ag and es_ejemplo;
  get diagnostics v_borrados = row_count;
  delete from public.clientes c
   where c.agencia_id = ag and c.es_ejemplo
     and not exists (select 1 from public.leads l where l.cliente_id = c.id);
  return v_borrados;
end;
$$;

-- Empezar de cero: borra leads, clientes, tareas e historial. No toca equipo, score ni plan.
create function public.borrar_todo(p_confirmacion text)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  ag uuid := public.mi_agencia_id();
  v_leads integer;
  v_clientes integer;
begin
  if ag is null or not public.soy_gerente() then
    raise exception 'Solo el gerente puede borrar los datos';
  end if;
  if p_confirmacion is distinct from 'BORRAR' then
    raise exception 'Falta la confirmación';
  end if;
  delete from public.leads where agencia_id = ag;
  get diagnostics v_leads = row_count;
  delete from public.clientes where agencia_id = ag;
  get diagnostics v_clientes = row_count;
  return jsonb_build_object('leads', v_leads, 'clientes', v_clientes);
end;
$$;

revoke execute on function public.contar_datos(), public.cargar_datos_ejemplo(),
  public.borrar_datos_ejemplo(), public.borrar_todo(text) from public, anon;
grant execute on function public.contar_datos(), public.cargar_datos_ejemplo(),
  public.borrar_datos_ejemplo(), public.borrar_todo(text) to authenticated;

commit;
