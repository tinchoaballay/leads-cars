# PASO 2 — Base de datos en Supabase

Guardar en el proyecto como `docs/PASO-02-SUPABASE.md` (reemplaza la versión anterior).
Hacé los puntos en orden. Si ya hiciste alguno, saltealo. Si algo da error, **frená** y pegale a Claude el mensaje completo.

## Contexto para Claude
- El usuario (Martín) no sabe programar bien: un paso por vez, en español rioplatense, diciendo dónde hacer clic y qué debería ver. Usa Windows y la terminal de VS Code.
- Repo: `tinchoaballay/leads-cars`. Carpeta: `C:\Users\Tincho\Desktop\Leads Cars`. Web: https://leads-cars.vercel.app
- La fuente de verdad del comportamiento es `prototipo/leads-automotor.html`; la memoria del proyecto es `CLAUDE.md`.
- Nunca pedir ni subir claves secretas. No dar un paso por hecho sin que él confirme el resultado.
- Modelo de negocio: registro gratis, 14 días de prueba, después se bloquea y ofrece la membresía con un contacto para coordinar el pago (sin pasarela). Martín es superadmin y activa o suspende agencias.

---

## 1. Crear el proyecto en Supabase
1. Entrá a supabase.com → **Sign in** → **Continue with GitHub**.
2. Si te pide organización: nombre libre, plan **Free**.
3. **New project**:
   - Name: `leads-automotor`
   - Database Password: generala y guardala fuera del proyecto.
   - Region: **South America (São Paulo)**
4. **Create new project** y esperá un par de minutos.

## 2. Preparar los archivos
En la terminal de VS Code, una línea por vez:
```
git checkout main
git pull
git checkout -b paso-02-base-de-datos
```
Después copiá:
- `0001_esquema_inicial.sql` → `supabase/migrations/`
- `0002_superadmin_y_prueba.sql` → `supabase/migrations/`
- este documento → `docs/`

## 3. Ejecutar los dos scripts
En Supabase → **SQL Editor** → **New query**:
1. Pegá **todo** `0001_esquema_inicial.sql` → **Run**. Tiene que decir **Success**.
2. Otra consulta nueva: pegá **todo** `0002_superadmin_y_prueba.sql` → **Run**. Tiene que decir **Success**.

Cada uno se ejecuta **una sola vez**.

## 4. Verificar las tablas
```sql
select tablename, rowsecurity from pg_tables
where schemaname = 'public' order by tablename;
```
**Esperado:** 9 filas, todas con `true`.

## 5. Crear tu usuario
**Authentication → Users → Add user → Create new user**. Tu email, una contraseña, y confirmá el email automáticamente si aparece la opción.

## 6. Hacerte superadmin y cargar datos de prueba
Pegá esto, cambiá `TU-EMAIL-ACA` (aparece **2 veces**) y ejecutá:
```sql
insert into public.superadmins (user_id)
select id from auth.users where email = 'TU-EMAIL-ACA';

with nueva as (
  insert into public.agencias (nombre, estado) values ('Agencia de prueba', 'activa') returning id
)
insert into public.perfiles (id, agencia_id, nombre, rol)
select u.id, nueva.id, 'Gerente de prueba', 'gerente'
from nueva, auth.users u where u.email = 'TU-EMAIL-ACA';

insert into public.clientes (agencia_id, nombre, telefono)
select id, 'Cliente de prueba', '381 555-0100'
from public.agencias where nombre = 'Agencia de prueba';

insert into public.leads (agencia_id, cliente_id, vendedor_id, origen, marca, modelo, anio)
select c.agencia_id, c.id, p.id, 'WhatsApp', 'Toyota', 'Hilux', 2019
from public.clientes c
join public.perfiles p on p.agencia_id = c.agencia_id
where c.nombre = 'Cliente de prueba';
```

## 7. Verificar los datos
```sql
select a.nombre, a.estado, p.rol, l.marca, l.modelo, l.etapa,
       (select count(*) from public.superadmins) as superadmins
from public.leads l
join public.agencias a on a.id = l.agencia_id
join public.perfiles p on p.id = l.vendedor_id;
```
**Esperado:** 1 fila: `Agencia de prueba | activa | gerente | Toyota | Hilux | nuevo | 1`.
Si no devuelve filas, revisá que el email esté bien escrito.

## 8. Guardar las claves
1. En Supabase: **Project Settings** → **API** (o "API Keys" / "Data API").
2. Copiá la **Project URL** y la clave **Publishable** (o **anon**). **Nunca** la `secret` / `service_role`.
3. En la raíz del proyecto creá `.env.local`:
```
VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
VITE_SUPABASE_KEY=TU-CLAVE-PUBLICA
```
4. Creá `.env.example`:
```
VITE_SUPABASE_URL=
VITE_SUPABASE_KEY=
```

## 9. Actualizar CLAUDE.md
Marcá el paso 2 como hecho, poné "Paso en curso: 3 (login y roles)" y agregá en "Decisiones tomadas":
```
- 2026-12-06: Supabase, proyecto leads-automotor, São Paulo, plan Free (pasar a Pro antes de datos reales).
- 2026-12-06: migraciones 0001 (esquema y RLS) y 0002 (superadmin y prueba de 14 días). Cambios futuros = archivos nuevos.
- 2026-12-06: sin pasarela de pago; el superadmin activa o suspende agencias a mano.
- 2026-12-06: variables VITE_SUPABASE_URL y VITE_SUPABASE_KEY (clave pública).
```

## 10. Subir a GitHub
```
git status
```
**Importante:** `.env.local` **no** tiene que aparecer. Si aparece, frená. Si no aparece:
```
git add .
git commit -m "feat: base de datos, superadmin y prueba de 14 dias (paso 2)"
git push -u origin paso-02-base-de-datos
git checkout main
git merge paso-02-base-de-datos
git push
```

---

## Qué sigue: paso 3
- Registro e inicio de sesión (usa `registrar_agencia` y `mi_estado`).
- Pantalla de prueba vencida con la oferta y el contacto (**falta definir WhatsApp o email, y precio**).
- Panel de superadmin (usa `admin_listar_agencias` y `admin_cambiar_estado`).
- Invitación de vendedores (a definir).
- Probar con 2 agencias que ninguna vea datos de la otra.
