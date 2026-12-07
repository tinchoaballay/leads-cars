-- =====================================================================
-- Leads Automotor — Paso 2: esquema inicial de la base de datos
-- Archivo: supabase/migrations/0001_esquema_inicial.sql
-- Se ejecuta UNA sola vez, en Supabase > SQL Editor, sobre un proyecto vacío.
--
-- Reglas que implementa:
--  * Cada tabla de negocio lleva agencia_id (multiagencia).
--  * Seguridad por filas (RLS): una agencia nunca ve datos de otra.
--  * El vendedor ve solo sus leads. El gerente ve todos los de su agencia.
--  * Integridad: no se puede mezclar datos de agencias distintas
--    (claves foráneas compuestas con agencia_id).
--  * Historial (actividades y eventos del score) solo se agrega: no se edita ni se borra.
--  * Nadie puede borrar filas desde la app (los leads se cierran, no se borran).
-- Los valores de texto (etapas, señales, créditos) usan las mismas claves
-- que el prototipo, para portar la lógica sin traducciones.
-- =====================================================================

-- ---------- Tablas ----------

create table public.agencias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  creada_en timestamptz not null default now()
);

create table public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  agencia_id uuid not null references public.agencias (id) on delete cascade,
  nombre text not null,
  rol text not null check (rol in ('vendedor', 'gerente')),
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  unique (id, agencia_id)
);
create index perfiles_agencia_idx on public.perfiles (agencia_id);

-- Configuración del score, una fila por agencia (se crea sola con la agencia).
create table public.config_score (
  agencia_id uuid primary key references public.agencias (id) on delete cascade,
  puntos jsonb not null default '{
    "contacto": 10, "precio": 10, "financ": 10, "presupuesto": 10,
    "usado": 5, "agendo": 15, "visita": 20, "oferta": 15,
    "sinresp": -5, "pospuso": -10, "descarto": -20, "yacompro": 0
  }'::jsonb,
  dias_sin_contacto_antes_de_bajar integer not null default 3 check (dias_sin_contacto_antes_de_bajar >= 0),
  puntos_que_baja_por_dia integer not null default 2 check (puntos_que_baja_por_dia >= 0),
  maximo_que_puede_bajar integer not null default 40 check (maximo_que_puede_bajar >= 0),
  umbral_tibio integer not null default 31 check (umbral_tibio between 1 and 99),
  umbral_caliente integer not null default 66 check (umbral_caliente between 1 and 100),
  check (umbral_tibio < umbral_caliente)
);

create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null references public.agencias (id) on delete cascade,
  nombre text not null,
  telefono text not null,
  -- Últimos 10 dígitos del teléfono: sirve para detectar duplicados (igual que el prototipo).
  telefono_clave text generated always as (right(regexp_replace(telefono, '\D', '', 'g'), 10)) stored,
  email text,
  creado_en timestamptz not null default now(),
  unique (id, agencia_id)
);
-- Un mismo teléfono (7 dígitos o más) no puede repetirse dentro de la misma agencia.
create unique index clientes_telefono_unico
  on public.clientes (agencia_id, telefono_clave)
  where length(telefono_clave) >= 7;

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null references public.agencias (id) on delete cascade,
  cliente_id uuid not null,
  vendedor_id uuid,  -- null = sin asignar (solo lo ve el gerente)
  origen text not null check (origen in (
    'WhatsApp', 'Instagram', 'Facebook', 'Mercado Libre', 'Google',
    'Web propia', 'Salón de ventas', 'Referido', 'Teléfono', 'Otro')),
  primera_fuente text,
  marca text,
  modelo text,
  anio smallint check (anio between 1980 and 2035),
  presupuesto text,
  forma_pago text check (forma_pago in ('Contado', 'Financiado', 'Mixto')),
  entrega_usado boolean not null default false,
  etapa text not null default 'nuevo' check (etapa in (
    'nuevo', 'contactado', 'calificado', 'visita', 'cotizacion',
    'negociacion', 'reservado', 'ganado', 'perdido')),
  -- Crédito (informativo): noneeds, porevaluar, financiera, propio, no. Null = sin clasificar.
  credito text check (credito in ('noneeds', 'porevaluar', 'financiera', 'propio', 'no')),
  -- Temperatura manual: si es null, la temperatura sale del score.
  temperatura_manual text check (temperatura_manual in ('frio', 'tibio', 'caliente')),
  temperatura_manual_motivo text,
  temperatura_manual_por uuid,
  temperatura_manual_en timestamptz,
  motivo_perdida text check (motivo_perdida in (
    'Precio', 'Compró en otro lado', 'Sin financiación', 'No responde', 'Ya compró', 'Otro')),
  creado_en timestamptz not null default now(),
  ultima_interaccion timestamptz not null default now(),
  primer_contacto_en timestamptz,
  cerrado_en timestamptz,
  unique (id, agencia_id),
  -- El motivo es obligatorio cuando la temperatura se cambia a mano.
  check (temperatura_manual is null or length(trim(coalesce(temperatura_manual_motivo, ''))) > 0),
  -- Cliente, vendedor y autor del cambio tienen que ser de la misma agencia que el lead.
  foreign key (cliente_id, agencia_id) references public.clientes (id, agencia_id),
  foreign key (vendedor_id, agencia_id) references public.perfiles (id, agencia_id),
  foreign key (temperatura_manual_por, agencia_id) references public.perfiles (id, agencia_id)
);
create index leads_agencia_vendedor_idx on public.leads (agencia_id, vendedor_id);
create index leads_agencia_etapa_idx on public.leads (agencia_id, etapa);
create index leads_cliente_idx on public.leads (cliente_id);

create table public.tareas (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null references public.agencias (id) on delete cascade,
  lead_id uuid not null,
  tipo text not null check (tipo in (
    'Llamar', 'Responder', 'Enviar cotización', 'Coordinar visita',
    'Visita / test drive', 'Pedir documentación', 'Volver a contactar', 'Primer contacto')),
  vence_en timestamptz not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'completada', 'cancelada')),
  creada_en timestamptz not null default now(),
  foreign key (lead_id, agencia_id) references public.leads (id, agencia_id) on delete cascade
);
create index tareas_lead_idx on public.tareas (lead_id);
create index tareas_pendientes_idx on public.tareas (agencia_id, estado, vence_en);

-- Historial de lo que pasó con cada lead (llamadas, mensajes, notas y cambios del sistema).
create table public.actividades (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null references public.agencias (id) on delete cascade,
  lead_id uuid not null,
  tipo text not null check (tipo in ('WhatsApp', 'Llamada', 'En persona', 'Email', 'Nota', 'Cambio')),
  resultado text not null,
  nota text,
  es_sistema boolean not null default false,
  por uuid,
  creada_en timestamptz not null default now(),
  foreign key (lead_id, agencia_id) references public.leads (id, agencia_id) on delete cascade,
  foreign key (por, agencia_id) references public.perfiles (id, agencia_id)
);
create index actividades_lead_idx on public.actividades (lead_id, creada_en);

-- Señales que suman o restan puntos al score de cada lead.
create table public.eventos_score (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null references public.agencias (id) on delete cascade,
  lead_id uuid not null,
  senal text not null check (senal in (
    'contacto', 'precio', 'financ', 'presupuesto', 'usado', 'agendo',
    'visita', 'oferta', 'sinresp', 'pospuso', 'descarto', 'yacompro')),
  creado_en timestamptz not null default now(),
  foreign key (lead_id, agencia_id) references public.leads (id, agencia_id) on delete cascade
);
create index eventos_score_lead_idx on public.eventos_score (lead_id);

-- ---------- Al crear una agencia, se crea su configuración de score ----------

create function public.crear_config_score()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.config_score (agencia_id) values (new.id);
  return new;
end;
$$;

create trigger agencias_crear_config
  after insert on public.agencias
  for each row execute function public.crear_config_score();

-- ---------- Funciones auxiliares para la seguridad ----------

-- Agencia del usuario que está usando la app (null si el perfil no existe o está inactivo).
create function public.mi_agencia_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select agencia_id from public.perfiles where id = auth.uid() and activo
$$;

create function public.soy_gerente()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.perfiles
    where id = auth.uid() and activo and rol = 'gerente'
  )
$$;

-- ---------- Permisos: la app puede leer, crear y editar, pero nunca borrar ----------

revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;

grant select, update on public.agencias to authenticated;
grant select, update on public.perfiles to authenticated;
grant select, update on public.config_score to authenticated;
grant select, insert, update on public.clientes to authenticated;
grant select, insert, update on public.leads to authenticated;
grant select, insert, update on public.tareas to authenticated;
grant select, insert on public.actividades to authenticated;
grant select, insert on public.eventos_score to authenticated;

-- ---------- Seguridad por filas (RLS) ----------

alter table public.agencias enable row level security;
alter table public.perfiles enable row level security;
alter table public.config_score enable row level security;
alter table public.clientes enable row level security;
alter table public.leads enable row level security;
alter table public.tareas enable row level security;
alter table public.actividades enable row level security;
alter table public.eventos_score enable row level security;

-- Agencias: cada usuario ve su agencia; solo el gerente la edita.
create policy agencias_ver on public.agencias
  for select to authenticated
  using (id = public.mi_agencia_id());
create policy agencias_editar on public.agencias
  for update to authenticated
  using (id = public.mi_agencia_id() and public.soy_gerente())
  with check (id = public.mi_agencia_id());

-- Perfiles: se ven los de la propia agencia; solo el gerente los edita.
-- (Crear perfiles e invitar vendedores se resuelve en el paso 3.)
create policy perfiles_ver on public.perfiles
  for select to authenticated
  using (agencia_id = public.mi_agencia_id());
create policy perfiles_editar on public.perfiles
  for update to authenticated
  using (agencia_id = public.mi_agencia_id() and public.soy_gerente())
  with check (agencia_id = public.mi_agencia_id());

-- Configuración del score: la ve toda la agencia; solo el gerente la edita.
create policy config_score_ver on public.config_score
  for select to authenticated
  using (agencia_id = public.mi_agencia_id());
create policy config_score_editar on public.config_score
  for update to authenticated
  using (agencia_id = public.mi_agencia_id() and public.soy_gerente())
  with check (agencia_id = public.mi_agencia_id());

-- Clientes: compartidos dentro de la agencia (para detectar teléfonos repetidos).
create policy clientes_ver on public.clientes
  for select to authenticated
  using (agencia_id = public.mi_agencia_id());
create policy clientes_crear on public.clientes
  for insert to authenticated
  with check (agencia_id = public.mi_agencia_id());
create policy clientes_editar on public.clientes
  for update to authenticated
  using (agencia_id = public.mi_agencia_id())
  with check (agencia_id = public.mi_agencia_id());

-- Leads: el vendedor ve y edita los suyos; el gerente, todos los de su agencia.
create policy leads_ver on public.leads
  for select to authenticated
  using (agencia_id = public.mi_agencia_id()
         and (public.soy_gerente() or vendedor_id = auth.uid()));
create policy leads_crear on public.leads
  for insert to authenticated
  with check (agencia_id = public.mi_agencia_id()
              and (public.soy_gerente() or vendedor_id = auth.uid()));
create policy leads_editar on public.leads
  for update to authenticated
  using (agencia_id = public.mi_agencia_id()
         and (public.soy_gerente() or vendedor_id = auth.uid()))
  with check (agencia_id = public.mi_agencia_id()
              and (public.soy_gerente() or vendedor_id = auth.uid()));

-- Tareas, actividades y eventos: siguen la visibilidad del lead al que pertenecen
-- (la consulta a leads ya aplica sus propias reglas de seguridad).
create policy tareas_ver on public.tareas
  for select to authenticated
  using (agencia_id = public.mi_agencia_id()
         and exists (select 1 from public.leads l where l.id = lead_id));
create policy tareas_crear on public.tareas
  for insert to authenticated
  with check (agencia_id = public.mi_agencia_id()
              and exists (select 1 from public.leads l where l.id = lead_id));
create policy tareas_editar on public.tareas
  for update to authenticated
  using (agencia_id = public.mi_agencia_id()
         and exists (select 1 from public.leads l where l.id = lead_id))
  with check (agencia_id = public.mi_agencia_id());

create policy actividades_ver on public.actividades
  for select to authenticated
  using (agencia_id = public.mi_agencia_id()
         and exists (select 1 from public.leads l where l.id = lead_id));
create policy actividades_crear on public.actividades
  for insert to authenticated
  with check (agencia_id = public.mi_agencia_id()
              and exists (select 1 from public.leads l where l.id = lead_id));

create policy eventos_score_ver on public.eventos_score
  for select to authenticated
  using (agencia_id = public.mi_agencia_id()
         and exists (select 1 from public.leads l where l.id = lead_id));
create policy eventos_score_crear on public.eventos_score
  for insert to authenticated
  with check (agencia_id = public.mi_agencia_id()
              and exists (select 1 from public.leads l where l.id = lead_id));
