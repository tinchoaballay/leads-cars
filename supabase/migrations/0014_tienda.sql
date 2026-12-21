-- Paso 16: tienda pública.
-- Cada agencia tiene un enlace (/tienda/<slug>), un WhatsApp y la opción de mostrar u ocultar precios.
-- El público no toca las tablas: solo habla con dos funciones que devuelven campos públicos.
begin;

alter table public.agencias add column slug text;
alter table public.agencias add column whatsapp text;
alter table public.agencias add column mostrar_precios boolean not null default true;

-- "Autos del Norte S.A." → "autos-del-norte-s-a". Si ya existe, se agrega -2, -3…
create function public.generar_slug(p_nombre text)
returns text language plpgsql set search_path = public
as $$
declare
  base text;
  candidato text;
  n int := 1;
begin
  base := lower(translate(coalesce(p_nombre, ''), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN'));
  base := regexp_replace(base, '[^a-z0-9]+', '-', 'g');
  base := trim(both '-' from base);
  base := left(base, 36);
  base := trim(both '-' from base);
  if length(base) < 3 then base := 'agencia'; end if;
  candidato := base;
  while exists (select 1 from public.agencias where slug = candidato) loop
    n := n + 1;
    candidato := base || '-' || n;
  end loop;
  return candidato;
end;
$$;

create function public.agencias_slug_auto()
returns trigger language plpgsql set search_path = public
as $$
begin
  if new.slug is null then
    new.slug := public.generar_slug(new.nombre);
  end if;
  return new;
end;
$$;
create trigger agencias_slug before insert on public.agencias
  for each row execute function public.agencias_slug_auto();

-- Las agencias que ya existen reciben su enlace.
do $$
declare a record;
begin
  for a in select id, nombre from public.agencias where slug is null order by creada_en loop
    update public.agencias set slug = public.generar_slug(a.nombre) where id = a.id;
  end loop;
end $$;

alter table public.agencias alter column slug set not null;
alter table public.agencias add constraint agencias_slug_formato
  check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 40);
create unique index agencias_slug_unico on public.agencias (slug);

-- El gerente configura su tienda (la app no puede editar estas columnas directamente).
create function public.guardar_tienda(p_slug text, p_whatsapp text, p_mostrar_precios boolean)
returns void language plpgsql security definer set search_path = public
as $$
declare
  ag uuid := public.mi_agencia_id();
  v_slug text := lower(trim(coalesce(p_slug, '')));
  v_wpp text := nullif(regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g'), '');
begin
  if ag is null or not public.soy_gerente() then
    raise exception 'Solo el gerente puede configurar la tienda';
  end if;
  if v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(v_slug) not between 3 and 40 then
    raise exception 'El enlace debe tener entre 3 y 40 letras minúsculas, números o guiones';
  end if;
  if exists (select 1 from public.agencias where slug = v_slug and id <> ag) then
    raise exception 'Ese enlace ya lo usa otra agencia';
  end if;
  if v_wpp is not null and length(v_wpp) not between 10 and 15 then
    raise exception 'El WhatsApp no parece un número válido';
  end if;
  update public.agencias set slug = v_slug, whatsapp = v_wpp, mostrar_precios = coalesce(p_mostrar_precios, true)
   where id = ag;
end;
$$;
revoke execute on function public.guardar_tienda(text, text, boolean) from public, anon;
grant execute on function public.guardar_tienda(text, text, boolean) to authenticated;

-- Control de abuso del formulario: qué teléfonos y agencias consultaron y cuándo.
-- Sin políticas: nadie la lee desde la app, solo la función de abajo.
create table public.tienda_consultas (
  id bigint generated always as identity primary key,
  agencia_id uuid not null references public.agencias (id) on delete cascade,
  telefono_clave text not null,
  creada_en timestamptz not null default now()
);
create index tienda_consultas_idx on public.tienda_consultas (agencia_id, creada_en);
alter table public.tienda_consultas enable row level security;
revoke all on public.tienda_consultas from anon, authenticated;

-- Lo que ve el público. Si se pide una unidad, devuelve solo esa; si no, todas las publicadas.
-- Solo salen unidades publicadas y disponibles o reservadas. Nunca notas ni datos de leads.
create function public.tienda_datos(p_slug text, p_unidad uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare
  a public.agencias;
  r jsonb;
begin
  select * into a from public.agencias where slug = lower(trim(coalesce(p_slug, '')));
  if not found or not public.agencia_con_acceso(a) then
    return null;
  end if;

  select coalesce(jsonb_agg(x order by x->>'creada_en' desc), '[]'::jsonb) into r
  from (
    select jsonb_build_object(
      'id', u.id, 'tipo', u.tipo, 'marca', u.marca, 'modelo', u.modelo, 'version', u.version, 'anio', u.anio,
      'km', u.km, 'color', u.color, 'combustible', u.combustible, 'transmision', u.transmision,
      'precio', case when a.mostrar_precios then u.precio end,
      'moneda', u.moneda, 'estado', u.estado, 'descripcion', u.descripcion, 'creada_en', u.creada_en,
      'fotos', coalesce((select jsonb_agg(f.ruta order by f.orden) from public.unidad_fotos f where f.unidad_id = u.id), '[]'::jsonb)
    ) as x
    from public.unidades u
    where u.agencia_id = a.id and u.publicada and u.estado in ('disponible', 'reservada')
      and (p_unidad is null or u.id = p_unidad)
  ) t;

  return jsonb_build_object(
    'agencia', jsonb_build_object('nombre', a.nombre, 'whatsapp', a.whatsapp, 'mostrar_precios', a.mostrar_precios),
    'unidades', r
  );
end;
$$;
revoke execute on function public.tienda_datos(text, uuid) from public;
grant execute on function public.tienda_datos(text, uuid) to anon, authenticated;

-- El formulario de consulta: crea (o reutiliza) al cliente y deja el lead asignado al gerente.
-- Si el cliente ya tiene un lead abierto, suma la consulta ahí en vez de duplicarlo.
create function public.tienda_consultar(p_slug text, p_unidad uuid, p_nombre text, p_telefono text, p_mensaje text, p_trampa text default '')
returns void language plpgsql security definer set search_path = public
as $$
declare
  a public.agencias;
  u public.unidades;
  v_nombre text := left(trim(coalesce(p_nombre, '')), 80);
  v_tel text := trim(coalesce(p_telefono, ''));
  v_digitos text := regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g');
  v_clave text;
  v_msg text := nullif(left(trim(coalesce(p_mensaje, '')), 500), '');
  v_gerente uuid;
  v_cliente uuid;
  v_lead uuid;
  v_nota text;
  v_marca text;
  v_modelo text;
  v_anio smallint;
  v_titulo text;
begin
  -- Campo trampa: los bots lo completan. Se responde "ok" sin guardar nada.
  if coalesce(p_trampa, '') <> '' then
    return;
  end if;

  select * into a from public.agencias where slug = lower(trim(coalesce(p_slug, '')));
  if not found or not public.agencia_con_acceso(a) then
    raise exception 'Esta tienda no está disponible';
  end if;
  if v_nombre = '' then
    raise exception 'Escribí tu nombre';
  end if;
  if length(v_digitos) < 8 or length(v_digitos) > 15 then
    raise exception 'Escribí un teléfono válido, con código de área';
  end if;
  v_clave := right(v_digitos, 10);

  if p_unidad is not null then
    select * into u from public.unidades
     where id = p_unidad and agencia_id = a.id and publicada and estado in ('disponible', 'reservada');
    if not found then
      raise exception 'Esa unidad ya no está disponible';
    end if;
    v_marca := u.marca;
    v_modelo := trim(u.modelo || ' ' || u.version);
    v_anio := u.anio;
    v_titulo := u.marca || ' ' || u.modelo || ' ' || u.version || ' ' || u.anio;
  end if;

  -- Límites: 3 consultas por teléfono por día y 60 por agencia por hora.
  if (select count(*) from public.tienda_consultas
       where agencia_id = a.id and telefono_clave = v_clave and creada_en > now() - interval '1 day') >= 3 then
    raise exception 'Ya recibimos varias consultas tuyas. La agencia te va a contactar.';
  end if;
  if (select count(*) from public.tienda_consultas
       where agencia_id = a.id and creada_en > now() - interval '1 hour') >= 60 then
    raise exception 'Hay muchas consultas en este momento. Probá de nuevo en un rato.';
  end if;
  insert into public.tienda_consultas (agencia_id, telefono_clave) values (a.id, v_clave);

  select id into v_gerente from public.perfiles
   where agencia_id = a.id and rol = 'gerente' and activo order by creado_en limit 1;

  select id into v_cliente from public.clientes where agencia_id = a.id and telefono_clave = v_clave;
  if v_cliente is null then
    insert into public.clientes (agencia_id, nombre, telefono) values (a.id, v_nombre, v_tel) returning id into v_cliente;
  end if;

  v_nota := 'Consulta desde la tienda web' || coalesce(' por ' || v_titulo, '') ||
            coalesce('. ' || v_msg, '');

  select id into v_lead from public.leads
   where cliente_id = v_cliente and agencia_id = a.id and etapa not in ('ganado', 'perdido')
   order by creado_en desc limit 1;

  if v_lead is not null then
    update public.leads set ultima_interaccion = now() where id = v_lead;
    insert into public.actividades (agencia_id, lead_id, tipo, resultado, nota)
    values (a.id, v_lead, 'Nota', 'Nueva consulta', v_nota);
    if p_unidad is not null and not exists (
         select 1 from public.leads where id = v_lead and unidad_id = p_unidad
         union all select 1 from public.lead_autos where lead_id = v_lead and unidad_id = p_unidad) then
      insert into public.lead_autos (agencia_id, lead_id, marca, modelo, anio, unidad_id)
      values (a.id, v_lead, v_marca, v_modelo, v_anio, p_unidad);
    end if;
    insert into public.tareas (agencia_id, lead_id, tipo, vence_en)
    values (a.id, v_lead, 'Responder', now() + interval '1 hour');
  else
    insert into public.leads (agencia_id, cliente_id, vendedor_id, origen, primera_fuente, marca, modelo, anio, unidad_id)
    values (a.id, v_cliente, v_gerente, 'Web propia', 'Web propia', v_marca, v_modelo, v_anio, p_unidad)
    returning id into v_lead;
    insert into public.actividades (agencia_id, lead_id, tipo, resultado, nota)
    values (a.id, v_lead, 'Nota', 'Solo nota', v_nota);
    insert into public.tareas (agencia_id, lead_id, tipo, vence_en)
    values (a.id, v_lead, 'Primer contacto', now() + interval '1 hour');
  end if;
end;
$$;
revoke execute on function public.tienda_consultar(text, uuid, text, text, text, text) from public;
grant execute on function public.tienda_consultar(text, uuid, text, text, text, text) to anon, authenticated;

commit;
