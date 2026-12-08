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
* \[ ] 11b. Importar leads desde CSV
* \[ ] 12. Email diario con "Para hoy" (opcional)
* \[ ] 13. Analítica de uso, términos y privacidad (Ley 25.326), backups
* \[ ] 14. Piloto con la primera agencia

## Estado actual

Paso en curso: 11b (importar leads desde CSV)
Último commit: feat: reportes en PDF para el gerente
Pendiente inmediato: importar CSV vinculando teléfonos repetidos (no duplicar clientes)
Pendiente antes de que se registre gente de afuera: SMTP propio para los emails de Supabase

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

## Cómo retomar en una sesión nueva

1. Abrir la carpeta en VS Code con Claude Code, o pegar este archivo como primer mensaje.
2. Pedir: "Leé CLAUDE.md, revisá `git log --oneline -10` y decime en qué paso estamos".
3. Trabajar un paso por vez y cerrarlo con commit y actualización de este archivo. 



4. \## Pendiente: revisión visual del importador CSV
5. 
6. El importador CSV del paso 11b ya está implementado, probado funcionalmente en sus flujos principales y respaldado en GitHub.
7. 
8. Commit de referencia:
9. \- `87f3aa0 feat: completar importador CSV de leads`
10. 
11. \### Próxima tarea: revisión visual
12. 
13. Antes de realizar el próximo commit, debemos revisar y corregir detalles visuales y de presentación de la interfaz de importación CSV.
14. 
15. Prestar especial atención a:
16. 
17. 1\. \*\*Formulario de importación:\*\* revisar la distribución de campos, alineación, jerarquía visual, espaciados, botones, mensajes y presentación general de cada etapa.
18. 2\. \*\*Selector de opciones para procesar consultas:\*\* revisar el componente de selección múltiple excluyente (radio buttons / radio group). Ordenar visualmente las opciones, mejorar su presentación, alineación, separación y claridad.
19. 3\. \*\*Tarjetas de consultas y clientes:\*\* revisar cómo se muestran los nombres, teléfonos, cantidades de consultas y detalles desplegables.
20. 4\. \*\*Responsive:\*\* revisar especialmente en 390 px de ancho y también en escritorio.
21. 5\. \*\*Consistencia visual:\*\* mantener la identidad visual y los criterios de diseño que utiliza el resto del CRM.
22. 
23. \### Criterio de trabajo
24. 
25. \- No rehacer la lógica del importador si no es necesario.
26. \- No modificar funcionalidades que ya fueron validadas sin una razón concreta.
27. \- Separar los ajustes visuales de los cambios funcionales.
28. \- Revisar cada corrección en el navegador antes de continuar.
29. \- No realizar el próximo commit hasta terminar esta revisión visual.
30. 
31. \### Cierre de la tarea
32. 
33. Una vez terminada la revisión:
34. 1\. Ejecutar `npm test`.
35. 2\. Ejecutar `npm run build`.
36. 3\. Revisar el funcionamiento general y el diseño responsive.
37. 4\. Actualizar el roadmap y la documentación correspondiente.
38. 5\. Preparar los cambios para un nuevo commit en español.
39. 
40. El usuario realiza personalmente las modificaciones, los comandos Git, los commits y los push. No ejecutar ni realizar estas acciones por cuenta propia.
41. 

