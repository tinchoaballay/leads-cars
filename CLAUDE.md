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
Desde diciembre de 2026 también: stock de unidades (usados y 0 km), catálogo y tienda web pública por agencia
(ver "Stock, catálogo y tienda: diseño").
**No incluye:** cotizaciones, créditos, integraciones con APIs externas, importar stock desde CSV,
dominio propio por agencia, app móvil nativa, PWA instalable.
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
* \[x] 14. Stock interno: unidades, fotos y estados (usados y 0 km)
* \[x] 15. Vincular leads con unidades (estados automáticos, reportes de stock) + presupuesto estructurado (monto y moneda)
* \[x] 16. Tienda pública por agencia y formulario de consulta que crea el lead
* \[ ] 17. Compartir una unidad por WhatsApp
* \[ ] 18. Piloto con la primera agencia
* \[ ] 19. Términos y privacidad (Ley 25.326), después del piloto y antes de abrir a agencias ajenas
* \[ ] 20. Email diario con "Para hoy" (opcional)
* \[ ] 21. Analítica de uso y backups

## Estado actual

Paso en curso: identidad visual GENTORK dentro de la app (rama `identidad-gentork`, sin migración), probada en capturas; falta que Martín la pruebe y la publique. Publicados y confirmados: pasos 14 a 17, inteligencia comercial (0015 a 0018), tienda personalizable (0019), estadísticas (0020 y 0021), landing y dominio gentork.com, motos (0022).
Último commit: feat: compatibilidad con motos (migración 0022)
Pendiente inmediato: probar la identidad visual y publicarla; seguir con el piloto (paso 18: recorrido completo de una agencia nueva, repo privado, datos de prueba). Después, financiación por unidad y el portal central.
Pospuesto: paso 19 (términos y privacidad), paso 20 (email diario), paso 21 (analítica y backups) y SMTP propio. Se retoman después del piloto. Al pasar a datos reales, pasar Supabase a Pro (backups automáticos). Decisión del dueño (2026-12-19): el piloto sale sin términos ni política de privacidad; hasta entonces la tienda y el formulario solo se usan con agencias que conocen el piloto, y el formulario lleva una línea de aviso ("Al enviar, aceptás que la agencia te contacte").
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
* 2026-12-19: se amplía el alcance: stock, catálogo y tienda web pública, incluidos en el plan de todas las agencias (no es un extra pago). Decididos: unidades usadas y 0 km multimarca; cargan el gerente y los vendedores, desde cualquier dispositivo; la patente no se pide; no se importa stock por CSV; no hay dominio propio por agencia.

## Stock, catálogo y tienda: diseño

Idea central: cada lead se vincula a una unidad real del stock, y las consultas de la tienda entran solas al CRM como leads de origen "Web propia".

**Unidad** (`unidades`, una fila por auto físico): tipo (`usado` o `0km`), marca, modelo, versión, año, precio y moneda (ARS o USD, o "Consultar"), estado (`disponible`, `reservada`, `vendida`), publicada (sí/no), descripción, quién la cargó, fechas de alta y de venta.
* Usado: marca, modelo, versión, año, kilometraje (obligatorio) y color.
* 0 km: marca, modelo, versión y color.
* El color se elige, en ambos tipos, de una paleta fija con muestra de color (Blanco, Negro, Gris, Plata, Rojo, Azul, Verde, Amarillo, Naranja, Bordó, Beige, Otro). No se escriben los nombres comerciales de cada marca.
* Combustible y transmisión opcionales. No se guarda la patente.
* Fotos en `unidad_fotos` (ruta en Storage y orden). Se comprimen en el navegador antes de subir (lado largo 1600 px, calidad 80). Cada agencia solo escribe en su carpeta.
* Las reglas de acceso son por agencia: gerente y vendedores cargan y editan.

**Vínculo con leads:** `leads.unidad_id` y `lead_autos.unidad_id` (opcionales, `on delete set null`). Al cargar un lead se puede elegir una unidad del stock (completa marca, modelo y año) o dejar texto libre.
* "Señó" pasa la unidad a reservado; "Compró", a vendido con fecha de venta.
* "Perdido" con la unidad reservada por ese lead la libera.
* Si la unidad tiene otros leads abiertos, se avisa en la ficha.
* Reportes nuevos: días en stock, leads por unidad y unidades sin consultas.

**Tienda pública:** `/tienda/<slug-de-la-agencia>` y `/tienda/<slug>/<unidad>`, sin login. Se agrega `slug`, `whatsapp` y `mostrar_precios` a la agencia.
* Muestra solo las unidades publicadas, disponibles o reservadas (con la marca "Reservado").
* Los datos salen por funciones de la base que devuelven únicamente campos públicos. Nunca precio de costo, notas ni datos de leads.
* Formulario de consulta (nombre, teléfono, mensaje) por una función que crea cliente y lead de origen "Web propia" con la unidad vinculada, asignado al gerente. Aviso de contacto en el formulario. Protecciones: campo trampa, límite de consultas por teléfono y por agencia, validación del teléfono.
* El botón de WhatsApp abre `wa.me` con un mensaje armado con la unidad.
* Al ser una página renderizada en el navegador, los enlaces compartidos no muestran vista previa con foto. Si hace falta, se resuelve después con una función de Vercel que genere las etiquetas de vista previa.
* Es preciso agregar el archivo de reglas de Vercel para que las rutas de la tienda carguen la misma aplicación.
* Términos y privacidad completos quedan para el paso 19, después del piloto.

**Compartir por WhatsApp (paso 18):** botón en la unidad que abre `wa.me` con título, año, kilómetros, precio y el enlace de la tienda.

**Dominio:** de entrada se usan rutas dentro del dominio actual. Un dominio propio por agencia queda descartado. Más adelante, si se compra un dominio propio del producto, se puede pasar a subdominios (`agencia.midominio.com`).

**Almacenamiento:** con fotos comprimidas (unos 200 KB cada una, 8 por unidad) entran unas 600 unidades por GB. El plan gratuito de Supabase da 1 GB. Con varias agencias activas hay que pasar a Pro.
* 2026-12-19: migración 0012 (paso 14): tablas `unidades` y `unidad_fotos`, bucket público `unidades` en Storage (5 MB por archivo, JPG, PNG o WebP) y fecha de venta automática. Todo el equipo de la agencia carga y edita; solo el gerente borra unidades. Las fotos de cada agencia solo se pueden escribir en su carpeta `<agencia_id>/<unidad_id>/`. Pestaña "Stock" (`src/Stock.tsx`), reglas en `src/dominio/unidades.ts`, compresión de fotos en `src/fotos.ts` (lado largo 1600 px, JPEG 80, máximo 12 fotos por unidad). Estados con género femenino: `disponible`, `reservada`, `vendida`. Precio opcional (si falta se muestra "Consultar"), moneda USD o pesos. Color obligatorio, de la paleta fija, en usados y 0 km.

* 2026-12-20: migración 0013 (paso 15): `leads.unidad_id` y `lead_autos.unidad_id` (opcionales; la unidad debe ser de la misma agencia; si se borra la unidad el lead conserva el texto). `sincronizar_unidad`: al pasar a "reservado" la unidad queda reservada, al "ganado" queda vendida, al salir de "reservado" vuelve a disponible salvo que otro lead la tenga reservada; si compró otro auto distinto del reservado, el reservado se libera. `consultas_por_unidad` cuenta leads por unidad (principal y otros autos). Componentes `CamposAuto` y `SelectorUnidad` (elegir del stock rellena marca, modelo con versión y año; escribir a mano desvincula). La Ficha avisa si la unidad está vendida, reservada por otro o tiene otros leads abiertos. Stock muestra días en stock, consultas, "Sin consultas" y los interesados (el vendedor ve solo los suyos). Limitación conocida: si se cambia a mano la unidad de un lead reservado, la reserva anterior no se libera sola (se corrige desde Stock).
* 2026-12-20: presupuesto estructurado: `leads.presupuesto_monto` y `presupuesto_moneda` (USD o ARS); la columna de texto `presupuesto` se mantiene y se completa sola. Los textos antiguos o importados se interpretan solo cuando son claros ("USD 15.000", "$ 8.500.000"); "15 mil" no se adivina. Motivo: poder cruzar presupuesto con precios del stock.
* 2026-12-20: Fase 2 "inteligencia comercial" (especificación en PDF de Martín: 5 motores: oportunidades, inventario, rendimiento, acciones, ejecutiva). Decisión: no se construye antes del piloto. Orden: pasos 15, 16 y 18; después Oportunidades v1 con reglas simples y sin IA (unidad nueva → leads compatibles; pedido sin stock; lead caliente sin respuesta; cada oportunidad con motivo y resultado registrado); recién con datos reales del piloto se decide inventario, rendimiento, acciones con IA y asesor. Reglas a respetar: nada se ejecuta afuera sin autorización, no vigilar vendedores, no prometer probabilidades de venta, el nombre comercial del proyecto no está definido y es independiente de Nexigest. Requiere seguimiento de visitas y clics del catálogo (paso 16) e historial de precios (aún no existe).

* 2026-12-20: migración 0014 (paso 16, tienda pública): `agencias.slug` (único, se genera solo desde el nombre y se completó para las existentes), `whatsapp` y `mostrar_precios`. El gerente los edita con `guardar_tienda` (la app no puede escribir esas columnas directamente). El público (sin login) solo usa `tienda_datos(slug)` y `tienda_consultar(...)`, que devuelven solo campos públicos de unidades publicadas, disponibles o reservadas, y respetan `mostrar_precios`; si la agencia no tiene acceso (prueba vencida o suspendida) la tienda no se muestra. `tienda_consultar`: campo trampa, máximo 3 consultas por teléfono por día y 60 por agencia por hora (tabla `tienda_consultas`, sin acceso desde la app), crea el cliente y el lead de origen "Web propia" asignado al primer gerente activo con la unidad vinculada y tarea de primer contacto en 1 hora; si el cliente ya tiene un lead abierto suma la consulta ahí (nota, otro auto vinculado y tarea "Responder"). Frontend: `src/Tienda.tsx` + `src/tienda.css` (se carga aparte desde `main.tsx` cuando la ruta empieza con `/tienda/`), `src/ConfigTienda.tsx` (botón "Mi tienda" en Stock, solo gerente), `src/dominio/tienda.ts`, y `vercel.json` con la regla para que las rutas carguen la misma aplicación. Pendiente conocido: los enlaces compartidos no muestran vista previa con foto (se resolvería con una función de Vercel).

* 2026-12-20: paso 17 (sin migración): botón "Compartir por WhatsApp" en la hoja de cada unidad de Stock (abre WhatsApp para elegir contacto) y "Enviarle esta unidad por WhatsApp" en la Ficha del lead (va directo al cliente). El mensaje lleva título, kilómetros, precio (si la agencia muestra precios) y el enlace de la tienda; si la unidad no está publicada va sin enlace y se avisa. Reglas en `src/dominio/tienda.ts` (`mensajeCompartir`, `enlaceCompartir`).

* 2026-12-21: inteligencia comercial, paso A (categorías), rama `inteligencia-categorias`, migración 0015 (aditiva): `unidades.carroceria` (hatchback, sedan, suv, pickup, utilitario, monovolumen, coupe, cabrio) y `unidades.puertas` (2 a 5, opcional). En la base son opcionales para no romper unidades ya cargadas; la app pide la carrocería en las unidades nuevas o al editar. Stock: selector de carrocería en el formulario, filtro por carrocería con "Sin categoría", etiqueta "Falta categoría", la categoría en la tarjeta. Selector de unidades y tienda pública (filtros por carrocería solo con las categorías presentes, y la ficha) la usan también. `tienda_datos` devuelve carrocería y puertas. Siguiente (paso B): tabla de intereses del lead (carrocería, rango de años, puertas, usado o 0 km, y opcionales marca, transmisión, combustible; presupuesto solo si la moneda coincide, sin tipo de cambio), oportunidades (una por par lead y unidad, solo leads abiertos, el vendedor ve las suyas), tarjetas en "Para hoy" y cruce inverso en la ficha ("ya tenés N unidades que le encajan").

* 2026-12-21: inteligencia comercial, paso B (intereses y oportunidades), rama `inteligencia-intereses`, migración 0016 (aditiva). Tablas: `lead_intereses` (carrocería, año desde/hasta, puertas, usado o 0 km, marca, transmisión, combustible; todo opcional pero debe pedir algo; varios por lead; la agencia se completa sola) y `oportunidades` (una por par lead y unidad; estados pendiente, trabajada, descartada; la app solo las lee y cambia el estado, las crea el sistema). Funciones: `interes_encaja`, `cabe_en_presupuesto` (solo descarta si hay presupuesto y precio en la misma moneda; margen de 10 %), el trigger `unidad_buscar_oportunidades` (al insertar una unidad disponible, o al cambiar lo que la define, busca leads abiertos que encajen, excluyendo los que ya la tienen vinculada; una oportunidad descartada no vuelve) y `unidades_para_lead(lead)` (las unidades que hoy le encajan, respeta permisos). El vendedor ve solo las oportunidades de sus leads. Frontend: `src/Intereses.tsx` (formulario y sección "Qué busca" de la ficha, con las unidades que ya le encajan y botón Enviar por WhatsApp), `src/Oportunidades.tsx` (tarjetas en "Para hoy" con el motivo, enviar por WhatsApp que la marca como trabajada, ver ficha, descartar), plegable "¿Busca un tipo de auto?" en Nuevo lead, reglas y textos en `src/dominio/intereses.ts`. Limitaciones conocidas: la marca se compara por texto (VW no es Volkswagen: usar la lista sugerida); no hay tipo de cambio; no se incluye en el respaldo CSV; solo hay avisos dentro de la app (sin email). Siguiente: ver cómo se usa en el piloto antes de sumar inventario, rendimiento y asesor.

* 2026-12-21: migración 0017: al guardar lo que busca un lead (trigger en `lead_intereses`) también se crean avisos para las unidades que ya están en el stock y le encajan, solo las 3 más nuevas para no llenar "Para hoy"; la ficha sigue mostrando todas. Motivo: en la prueba de Martín el aviso solo aparecía al cargar una unidad nueva.

* 2026-12-22: migración 0018 y aviso rojo. Lo que busca un lead admite varias carrocerías ("hatchback o sedán"): `lead_intereses.carrocerias` (lista; los intereses existentes se copiaron; la columna vieja `carroceria` se conserva sin uso y `interes_encaja` todavía la entiende). En "Para hoy": contador rojo junto a la pestaña y al título, tarjeta de oportunidades en rojo, y un cartel rojo "¡Nueva oportunidad!" si entra una mientras se mira otra pestaña (la app consulta cada minuto y al volver a la ventana); el número también va en el título de la pestaña del navegador. Las oportunidades se agrupan por cliente: una tarjeta por lead con sus unidades (2 visibles, "Ver las N unidades"; "Enviar" marca esa unidad como trabajada, "Descartar todas" las descarta juntas) y el contador cuenta clientes, no unidades. Limitación: es un aviso dentro de la app, no llega por email ni al celular con la app cerrada.

* 2026-12-23: tienda personalizable, rama `tienda-personalizada`, migración 0019 (aditiva). Columnas nuevas en `agencias`: `nombre_comercial`, `descripcion` (400), `direccion`, `ciudad`, `lat`/`lng` (juntas o ninguna), `horarios` (200), `instagram` (solo el usuario), `facebook` (solo el nombre de página), `google_url` (solo enlaces de Google), `color_principal` (HEX), `logo_ruta`. Bucket público `marcas` (1 MB; PNG, JPG o WebP; sin SVG por seguridad): cada agencia escribe solo en su carpeta y solo el gerente. `guardar_marca` (solo gerente) guarda toda la identidad de una vez; lo que llega vacío se borra, así sirve para restablecer; la app no puede escribir esas columnas directo. `tienda_datos` devuelve además la identidad (el nombre es el comercial si existe). Pantalla: `ConfigTienda.tsx` (enlace y contacto, logo con vista previa, color con contraste automático, descripción, horarios, ubicación, redes, perfil de Google y vista previa "Así se ve"); el logo nuevo se sube recién al guardar y el anterior se borra. Tienda: `MarcaTienda.tsx` (cabecera con logo, "Dónde estamos" con mapa de OpenStreetMap, cómo llegar, llamar, Instagram, Facebook y "Ver opiniones en Google"), el color de marca se aplica con variables `--m-*` y el color de enlaces se ajusta al fondo claro u oscuro; el logo es el ícono de la pestaña. Reglas en `src/dominio/marca.ts`. Decisiones: no se trae reseñas con la API de Google (requiere clave y facturación, y sus condiciones lo limitan): solo un enlace al perfil; sin campo de sitio web (redundante con la tienda); un solo color principal; el pin se busca por dirección con Nominatim (OpenStreetMap) y se puede corregir pegando coordenadas. Pendiente para el portal: colores secundarios, foto de portada, vista previa del enlace con logo al compartir (requiere función de Vercel), reseñas con la API.

* 2026-12-25: estadísticas de la tienda v1, rama `estadisticas-tienda`, migración 0020 (aditiva). `unidad_stats_dia` (por unidad y día: apariciones en el catálogo, visitas a la ficha, clics en WhatsApp; sin IP, sin cookies, sin datos personales; días en hora de Argentina) y `tienda_busquedas_dia` (lo que buscaron los visitantes y dio cero resultados; solo texto simple, máximo 300 distintas por agencia y día). El público solo puede llamar a `tienda_registrar` (silenciosa; topes de 5.000 por contador y día; solo cuenta unidades publicadas de esa agencia). Lectura (solo logueados de la agencia): `stats_unidades`, `rendimiento_unidad` (período actual y anterior, serie diaria, consultas, datos del diagnóstico) y `busquedas_sin_resultado`. Tienda: `src/estadisticasTienda.ts` registra una vez por sesión y no cuenta a quien tiene sesión abierta ni a robots. Stock: cada card tiene un ítem "Rendimiento" que abre `Rendimiento.tsx` (tarjetas con variación contra el período anterior, gráfico diario, diagnóstico con acción sugerida) y arriba hay un resumen "Tienda web · últimos 30 días" con las búsquedas sin resultado; si la migración no está, el Stock funciona igual sin esto. Reglas y umbrales del diagnóstico en `src/dominio/estadisticas.ts` (prudentes: con pocos datos no opina). Pendiente (v2): historial de precios y efecto de cada baja, resumen semanal por mail, origen del tráfico, clics de Llamar y Cómo llegar por agencia, señal de lead caliente (con los términos de privacidad).

* 2026-12-25 (ajuste): las estadísticas de la tienda tienen pantalla propia, rama `estadisticas-pantalla`, migración 0021. En Stock queda una card-botón "Estadísticas de la tienda web" (resumen de 30 días) que abre `EstadisticasTienda.tsx`: período 7/30/90 días, totales, unidades más vistas, publicadas sin visitas y búsquedas sin resultado (hasta 50, de a 10 con "Ver más"); tocar una unidad abre su Rendimiento. Motivo: el desplegable dentro del Stock se hacía larguísimo con muchas búsquedas. `busquedas_sin_resultado(p_dias, p_limite)` reemplaza a la versión de un solo parámetro (tope 100).

* 2026-12-26: landing de presentación de GENTORK en la raíz (`/`), sin migración. Nombre comercial del software: GENTORK (identidad del PDF de Instagram: azul marino #062255, azul eléctrico #0066ff, celeste #6dcbff, Montserrat e Inter, rombos concéntricos y franjas inclinadas). Quien entra a `/` sin sesión ve la landing (`src/Raiz.tsx`, `src/landing/`); con sesión entra directo a la app. "Registrarse" lleva a `/?registro` y "Ingresar" a `/?ingresar` (la pantalla de acceso ya existente, `App.tsx`). La landing se carga aparte (lazy) y todos sus estilos viven bajo `.lp` para no tocar la app. Logo calcado a vector desde el PDF (`Logo.tsx`). Efectos: aparición al scrollear, contadores, parallax, inclinación de tarjetas, gráficos que se dibujan; se apagan con "reducir movimiento". Los datos de las maquetas son de muestra. Contenido sacado de los textos del PDF; no hay precios ni cifras de clientes inventadas. Pendiente: términos y privacidad (paso 19) antes de abrir al público.

* 2026-12-26: dominio del producto `gentork.com`, comprado en Namecheap (renovación anual, a nombre del dueño) y conectado a Vercel. La dirección principal es con www: `gentork.com` redirige a `www.gentork.com`. DNS en Namecheap (Advanced DNS): registro A `@` hacia la dirección que indica Vercel y CNAME `www` hacia el valor que indica Vercel (esos valores pueden cambiar: copiarlos siempre desde Vercel → Settings → Domains). Supabase (Authentication → URL Configuration): Site URL `https://www.gentork.com` y Redirect URLs `https://www.gentork.com/**` y `https://gentork.com/**`, más las anteriores de `leads-cars.vercel.app` y localhost, que se mantienen. `leads-cars.vercel.app` sigue funcionando. Los enlaces de la tienda se arman con la dirección desde la que se entra, así que conviene compartir siempre los de `gentork.com`. Registro todavía sin confirmación por mail (decisión del dueño para el piloto); el SMTP propio funciona en el plan gratuito de Supabase y se retoma antes de difundir la landing.

* 2026-12-26: compatibilidad con motos, migración 0022 (aditiva). Una misma agencia puede vender autos y motos: el tipo de vehículo va por unidad (`unidades.tipo_vehiculo`, 'auto' por defecto, así que todo lo cargado sigue igual). Las motos usan la misma columna `carroceria` como categoría (calle, naked, deportiva, scooter, enduro / trail, cross, custom, touring, cuatriciclo, cargo), no llevan puertas y suman `cilindrada` (cc, 20 a 3000, obligatoria en motos); en autos la cilindrada queda vacía (lo controla la base). `lead_intereses` suma `tipo_vehiculo` y rango de cilindrada (`cilindrada_desde`/`hasta`); el tipo solo no alcanza para guardar un interés. `interes_encaja` nunca cruza tipos (quien busca moto no recibe avisos de autos) y compara el rango de cilindrada; el trigger de oportunidades mira también tipo y cilindrada. `tienda_datos` devuelve `tipo_vehiculo` y `cilindrada`. Pantallas: selector Auto / Moto en la unidad y en "qué busca" (cambiarlo borra lo que ya no corresponde), filtros Autos / Motos en Stock y tienda solo si la agencia tiene de los dos, marcas y combustibles sugeridos por tipo, textos "vehículo" en lugar de "auto", landing y maquetas con una moto. Pendiente: validarlo con una agencia de motos real (categorías y marcas son una primera propuesta), tipo de vehículo en el CSV de importar stock (no existe) y en reportes por tipo.

* 2026-12-27: identidad visual GENTORK dentro de la app, rama `identidad-gentork`, sin migración. Pedido del dueño: que el sistema se vea tan profesional como la landing, manteniendo la distribución de botones y pantallas. Variables de `src/index.css` pasan a la paleta de la landing (marino `#062255`, azul eléctrico `#0066ff`, celeste `#6dcbff`; Montserrat para títulos y números, Inter para el texto; las fuentes se cargan solo desde `index.html`). Se mantiene el modo oscuro (sigue la configuración del dispositivo) sobre fondo marino. Cabecera nueva (`src/Cabecera.tsx`): barra marino siempre, con el logo vectorial, agencia y usuario, y un menú de la cuenta (avatar con Mi equipo, Panel de superadmin y Salir; reemplaza los tres botones sueltos). La barra también aparece en "Mi equipo". Pestañas con subrayado azul y en el mismo lugar de siempre. Tarjetas con esquina superior derecha redondeada y barra de degradé a la izquierda, botones primarios con brillo, títulos de sección con rombo, hojas con franja de degradé. Ingreso, registro, invitaciones y avisos usan una pantalla marino con rombos (`.acceso`). El texto "Leads" como marca pasó a GENTORK (también el título de la pestaña del navegador). La tienda pública hereda los colores base: sin color de marca de la agencia queda en azul GENTORK, y sus títulos pasan a Montserrat; los colores que elige la agencia no cambian.

* 2026-12-27: aviso de la prueba gratis y mail de contacto, rama `aviso-prueba`, sin migración. El recuadro amarillo se reemplaza por una franja de ancho completo bajo la cabecera (`src/AvisoPrueba.tsx`, reglas en `src/dominio/prueba.ts`) que sube de tono al acercarse el vencimiento: azul con más de 7 días ("Tu prueba gratis vence el viernes 8 de enero · quedan 12 días"), ámbar entre 4 y 7, roja con 3 o menos ("vence mañana", "vence hoy"). El gerente ve el botón "Activar mi plan", que abre el mail con el nombre de la agencia en el asunto; los vendedores ven solo el aviso. El mail de contacto pasa a `gentorkcontacto@gmail.com` (`src/config.ts`; lo usan la franja, la pantalla de cuenta bloqueada y la landing). Es provisorio: el dominio gentork.com se compró sin casilla de correo propia; cuando se contrate una (por ejemplo `contacto@gentork.com`), se cambia en ese único archivo.

## Cómo retomar en una sesión nueva

1. Abrir la carpeta en VS Code con Claude Code, o pegar este archivo como primer mensaje.
2. Pedir: "Leé CLAUDE.md, revisá `git log --oneline -10` y decime en qué paso estamos".
3. Trabajar un paso por vez y cerrarlo con commit y actualización de este archivo.
4. El usuario hace personalmente los comandos Git, los commits y los push. Claude no los ejecuta.
