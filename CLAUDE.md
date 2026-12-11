# Leads Automotor — Contexto del proyecto

> Este archivo es la memoria del proyecto. Claude Code lo lee solo al abrir la carpeta.
> En una sesión nueva sin Claude Code, pegá este archivo completo como primer mensaje.
> Al terminar cada paso: tildá el roadmap, anotá decisiones y hacé commit.

## Qué es

CRM de **leads** para agencias de autos. Aplicación web, pensada para usarse bien desde el navegador
del celular y de la computadora (diseño responsive). No es una app móvil ni una PWA instalable.
Cada agencia tiene vendedores y un gerente. El producto se prueba como piloto en pocas agencias.

## Alcance (cerrado)

Incluye: leads, clientes, tareas, registro de actividad, score y temperatura, lista "Para hoy",
tablero por etapas, resumen, configuración de puntos del score (gerente).
**No incluye:** stock, sitio web público, cotizaciones, créditos, integraciones con APIs externas,
app móvil nativa, PWA instalable.
Los botones de WhatsApp y llamada son enlaces directos (wa.me, tel:).

## Fuente de verdad del comportamiento

`prototipo/leads-automotor.html` (archivo único, datos en localStorage).
Es la referencia de pantallas, textos en español rioplatense, reglas de score y flujos.
Hay que portarlo, no reinventarlo. Ante duda, se hace lo que hace el prototipo.

## Stack decidido

* Frontend: React + Vite + TypeScript, aplicación web responsive
* Backend: Supabase (Postgres + Auth + RLS)
* Hosting: Vercel (conectado a GitHub: cada push despliega solo)
* Repositorio: Git + GitHub (privado)
* Idioma de la interfaz: español (Argentina). Moneda y fechas: es-AR.

## Reglas de negocio clave (vienen del prototipo)

* Etapas: nuevo, contactado, calificado, visita, cotizacion, negociacion, reservado, ganado, perdido.
Cerradas: ganado y perdido.
* Temperatura: frío / tibio / caliente. Automática según score, o manual con motivo obligatorio y registro de quién y cuándo.
* Score 0–100: arranca en 10, suma o resta puntos por eventos (hablamos, pidió precio, financiación, presupuesto,
usado, agendó visita, hizo visita, oferta, sin respuesta, pospuso, descartó, ya compró = score 0).
Baja por inactividad: después de N días sin contacto, X puntos por día, con tope. Todo configurable por agencia.
Umbrales iniciales: tibio desde 31, caliente desde 66.
* El score mide señales comerciales. No mide solvencia ni decide créditos.
* Crédito: campo informativo (no necesita, por evaluar, parece calificar financiera, parece calificar propio, no califica).
* Teléfono duplicado: avisar y permitir agregar la consulta al lead abierto o crear uno nuevo. Nunca bloquear.
* Un lead abierto sin próxima tarea aparece como alerta.
* "Para hoy" ordena: tareas vencidas, parece calificar a crédito sin visita, calientes sin contacto 48 h, tareas de hoy, sin tarea.
* Roles: vendedor ve solo sus leads. Gerente ve todo y edita la configuración del score.

## Convenciones

* Cada tabla de negocio lleva `agencia\_id`. Seguridad por RLS, nunca solo en el frontend.
* Commits chicos, en español, con prefijo: `feat:`, `fix:`, `docs:`, `chore:`.
* Una rama por paso del roadmap (`paso-03-login`), merge a `main` al terminar.
* No guardar secretos en el repo. Variables en `.env.local` (ignorado por git) y `.env.example` documentado.
* Antes de cerrar un paso: que compile (`npm run build`), que se vea bien en pantalla chica (390 px de ancho) y en computadora, y que el roadmap esté actualizado.

## Roadmap

* \[x] 0. Preparar entorno (Node, Git, VS Code, cuentas de GitHub y Supabase) y crear el repo con este archivo y el prototipo
* \[x] 1. Proyecto React + Vite + TS, base limpia y primer deploy en Vercel
* \[x] 2. Esquema de base de datos en Supabase (agencias, usuarios, clientes, leads, tareas, actividades, eventos) y reglas RLS
* \[x] 3. Login y roles; el gerente invita vendedores
* \[x] 4. Portar lógica de negocio (score, temperatura, etapas) a módulos con tests
* \[x] 5. Pantalla "Para hoy"
* \[x] 6. Nuevo lead con detección de duplicados
* \[x] 7. Hoja "Registrar qué pasó" (actividad, score, próxima tarea)
* \[x] 8. Ficha del lead (etapa, crédito, auto, temperatura manual, tareas, historial)
* \[x] 9. Lista y tablero de leads con filtros
* \[x] 10. Resumen y configuración del score (gerente)
* \[x] 11a. Reportes en PDF para el gerente (por período)
* \[x] 11b. Importar leads desde CSV
* \[x] 11c. Datos de ejemplo y "Empezar de cero" (gerente)
* \[x] 12. Hoja "Registrar" simplificada (5 estados)
* \[x] 13. Nuevo lead con la misma hoja, DNI opcional y varios autos por lead
* \[ ] 14. Email diario con "Para hoy" (opcional)
* \[ ] 15. Analítica de uso, términos y privacidad (Ley 25.326), backups
* \[ ] 16. Piloto con la primera agencia

## Estado actual

Paso en curso: ninguno. 12 y 13 hechos; falta unirlos a `main`.
Último commit: feat: nuevo lead con la hoja de Registrar, DNI y varios autos
Pendiente inmediato: recorrer de punta a punta el flujo de una agencia nueva (registro, invitar vendedor, cargar leads, resumen, PDF) y preparar el piloto (paso 16)
Pospuesto: paso 14 (email diario), paso 15 (términos, privacidad, analítica, backups) y SMTP propio. Se retoman después del piloto, o antes de que cargue datos reales una agencia ajena. Al pasar a datos reales, pasar Supabase a Pro (backups automáticos).
Pendiente de seguridad: repositorio público; pasarlo a privado en GitHub (Settings → Danger Zone → Change visibility).

## Decisiones tomadas

* 2026-12-06: el sistema es solo web, sin app móvil ni PWA por ahora.
* 2026-12-06: se publica en Vercel (https://leads-cars.vercel.app), conectado a GitHub; cada push a `main` despliega solo.
* 2026-12-06: Supabase, proyecto `leads-cars`, plan Free durante el desarrollo; pasar a Pro (25 USD/mes) cuando la primera agencia cargue datos reales. Un solo proyecto para todas las agencias.
* 2026-12-06: migraciones 0001 (esquema y RLS) y 0002 (superadmin y prueba de 14 días). Cambios futuros = archivos nuevos.
* 2026-12-06: registro gratuito con 14 días de prueba; al vencer se bloquea y se ofrece la membresía. Sin pasarela de pago: el superadmin activa o suspende agencias a mano.
* 2026-12-06: contacto para la membresía: tinchofreeplay@gmail.com (provisorio, en `src/config.ts`). Sin precio publicado: se anuncia una promo por tiempo limitado.
* 2026-12-06: variables VITE\_SUPABASE\_URL y VITE\_SUPABASE\_KEY (clave pública). Nunca la clave secret / service\_role.
* 2026-12-07: migración 0003: el gerente invita vendedores por email; se registran con el enlace `/?invitacion`.
* 2026-12-07: migración 0004: hasta 5 vendedores activos por agencia; el superadmin ve cuántos hay y puede cambiar el límite.
* 2026-12-07: en las instrucciones, explicar debajo de cada comando para qué sirve.
* 2026-12-07: migración 0005: `buscar\_duplicado` y `crear\_lead`. Los teléfonos argentinos se guardan en 10 dígitos y WhatsApp agrega 549 (`src/dominio/telefono.ts`).
* 2026-12-07: migración 0006: `registrar\_actividad`. La hoja "Registrar qué pasó" tiene un bloque Resultado (señó/reservó, venta concretada, no compra con motivo). No está en el prototipo: se agregó a pedido.
* 2026-12-07: migración 0007: `editar\_lead`. La ficha (`src/Ficha.tsx`) permite cambiar etapa, auto, crédito, temperatura y tareas, y reabrir leads cerrados. Textos compartidos en `src/textos.ts`.
* 2026-12-07: reportes en PDF (jsPDF) desde Resumen, solo gerente. Ventas y pérdidas cuentan por fecha de cierre; conversión = ventas / leads nuevos del período. No está en el prototipo: se agregó a pedido.
* 2026-12-07: las consultas grandes usan `src/todo.ts` para superar el límite de 1.000 filas.
* 2026-12-09: migración 0008: `leads.importado` y `crear_lead` con `base_anterior`. Importar CSV pregunta si son consultas nuevas o base anterior; la base anterior no crea tarea de primer contacto, no sale en "Para hoy" y no cuenta como ingresada en reportes, tiempo de respuesta ni conversión.
* 2026-12-09: el importador (`src/ImportarCSV.tsx`, `src/dominio/csv.ts`) lee CSV de Excel en Windows-1252, reconoce orígenes escritos distinto (el resto va a "Otro" y queda en la nota) y acepta años de 1980 a 2035, igual que la base.
* 2026-12-10: migración 0009: pestaña "Datos" (solo gerente, `src/Datos.tsx`). "Cargar datos de ejemplo" crea 12 leads marcados `es_ejemplo` y "Borrar datos de ejemplo" quita solo esos. "Empezar de cero" borra leads, clientes, tareas e historial de la agencia (se mantiene equipo, score y plan), pide escribir BORRAR y ofrece un respaldo CSV reimportable. Se descartó el borrado pedido por el vendedor con confirmación por mail: el vendedor no ve estas opciones.
* 2026-12-10: nueva identidad visual (índigo + petróleo, fuentes Inter y Manrope) reemplaza `src/index.css`. Las variables de color se mantienen porque las usa `ImportarCSV.css`.
* 2026-12-10: "Para hoy" usa tarjetas nuevas (`src/ParaHoy.tsx` y `src/index.css`): avatar con iniciales y color por temperatura, motivo destacado, vehículo y etapa, y acciones Registrar, WhatsApp y Llamar con íconos. La clase del motivo (`m-vencida`, `m-credito`, `m-caliente`, `m-hoy`, `m-sin_tarea`) define el color del borde.
* 2026-12-10: el paso 15 (términos, privacidad, analítica, backups) y el email propio quedan pospuestos hasta después del piloto.
* 2026-12-10: "Registrar" tiene 5 estados excluyentes (Sin respuesta, En charla / Cotizando, Visita / Test drive, Cerrado / Señado, Perdido). Visita pide Agendada o Ya vino; Cerrado pide Señó o Compró; Perdido pide motivo. Cada estado activa señales del score que ya existían (sin pesos nuevos), definido en `planDeRegistro` (`src/dominio/registrar.ts`). Chips "Deja usado" y "Con crédito" (A evaluar, Califica, No califica); "+ Más detalles" guarda Pidió precio, Dio presupuesto, Hizo una oferta y el medio. Compró y Perdido no agendan próximo contacto; Señó sugiere 3 días.
* 2026-12-10: migración 0010: nuevo valor de crédito `califica` (sin precisar financiera o propio). "Para hoy" lo trata igual que financiera y propio; la ficha sigue permitiendo precisarlo.
* 2026-12-10: migración 0011: `clientes.dni` (opcional, 6 a 9 números), tabla `lead_autos` (otros autos de interés, con las mismas reglas de visibilidad que las tareas y borrado permitido), `crear_lead` con DNI y autos, `registrar_actividad` con `auto_vendido` y `nuevo_lead` (crea el lead y registra en un solo paso). Si compró uno de los otros autos, ese pasa a ser el principal del lead y el anterior queda como otro auto. "+ Nuevo lead" usa la misma hoja de Registrar (`src/RegistroCampos.tsx`, compartida); si no se elige estado queda la tarea de primer contacto en 1 hora. El DNI también se importa y se respalda en CSV. Diseño original del paso 13: "+ Nuevo lead" abre la misma hoja que Registrar, con los datos del cliente arriba (nombre, teléfono, DNI opcional, auto y origen) y los 5 estados abajo. Cada lead puede tener varios autos: el actual queda como auto principal y se agrega una tabla de otros autos de interés; se muestra como "Corolla +2". Al cerrar la venta con varios autos se elige cuál compró. El DNI es un dato personal sensible: tenerlo en cuenta en el paso 15.

## Cómo retomar en una sesión nueva

1. Abrir la carpeta en VS Code con Claude Code, o pegar este archivo como primer mensaje.
2. Pedir: "Leé CLAUDE.md, revisá `git log --oneline -10` y decime en qué paso estamos".
3. Trabajar un paso por vez y cerrarlo con commit y actualización de este archivo.
4. El usuario hace personalmente los comandos Git, los commits y los push. Claude no los ejecuta.
