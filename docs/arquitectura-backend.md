# Radar de Clientes · Análisis inicial y arquitectura propuesta (backend + SaaS multitenant)

## 1. Dónde estamos hoy

- 100 % frontend (React 19 + Vite, ~14.400 líneas), sin servidor. Desplegado en Vercel.
- **Datos en el navegador** (localStorage, ~20 claves `radar_*`): leads guardados, bitácora de actividad, historial de búsquedas, lista de «no contactar», ajustes, perfil del vendedor, favoritos, cuota. Solo existen en el dispositivo del usuario; la copia de seguridad es un archivo manual.
- **Llamadas directas desde el navegador** a Google Places, PageSpeed y Gemini con llaves guardadas en el navegador.
- WhatsApp: se abre `wa.me`/WhatsApp Web con el mensaje armado; **la app no sabe si el mensaje se envió ni si el negocio respondió** (lo confirma la persona).
- Dos soluciones ofrecidas (ReservasIA y Tiendly) con textos fijos en el código.

### Riesgos y límites que esto genera

| Tema | Hoy | Consecuencia |
|---|---|---|
| Persistencia | Solo localStorage | Se pierde al borrar datos o cambiar de dispositivo; sin trabajo en equipo |
| Trazabilidad | Bitácora local editable | No hay auditoría confiable ni métricas de campaña entre usuarios |
| Seguridad | Llaves de Google/Gemini en el navegador | Cualquiera con acceso al navegador puede copiarlas; no se puede controlar el gasto por cliente |
| Multiusuario | No existe | Sin cuentas, roles ni separación entre agencias |
| Cumplimiento | «No contactar» local | Una baja registrada por un usuario no la ve el resto del equipo |
| Escala | Todo en memoria del cliente | Miles de leads vuelven lenta la app |

## 2. Arquitectura objetivo

```
Navegador / PWA (React)  ──►  API (BFF)  ──►  Postgres (multitenant, RLS)
                                │  ├─► Google Places / PageSpeed / Gemini (llaves SOLO en servidor)
                                │  └─► Cola de trabajos (análisis, envíos programados, recordatorios)
                                └─► Auth (usuarios, organizaciones, roles) · Storage (PDF, adjuntos) · Webhooks (WhatsApp Cloud API, futuro)
```

Principios:
1. **El frontend sigue igual de usable**: se introduce una capa de acceso a datos (`repositories`) con dos implementaciones, local (la actual) y remota. Así se migra módulo por módulo sin romper lo que funciona.
2. **Multitenant desde el día uno**: toda tabla lleva `tenant_id` y se protege con *Row Level Security* en Postgres; ningún dato se lee sin pasar por el tenant del usuario.
3. **Llaves y costos en el servidor**: las llamadas a Google y Gemini pasan por la API, con cuota y registro de consumo por tenant.
4. **Auditoría por eventos**: cada acción (búsqueda, guardado, mensaje generado/enviado, respuesta, baja) es un evento inmutable.

## 3. Modelo de datos inicial (PostgreSQL)

- `tenants` (id, nombre, plan, límites, estado)
- `users` (id, email, …) · `memberships` (user_id, tenant_id, rol: `owner | admin | vendedor | lector`)
- `businesses` (id de Google Places, nombre, dirección, teléfono, web, tipo, datos de Google; **compartido y de solo lectura** para ahorrar consultas)
- `leads` (tenant_id, business_id, estado del embudo, `solution_id`, notas, próxima acción, asignado a, puntaje, auditoría PageSpeed)
- `lead_events` (tenant_id, lead_id, tipo, payload, usuario, fecha) — la trazabilidad
- `searches` (tenant_id, zona, nicho, resultados, costo)
- `campaigns` (tenant_id, nombre, solución, nicho/zona, plantilla, estado) · `campaign_leads` (paso de la secuencia, estado)
- `message_templates` (tenant_id, solución, paso, tono, texto, versión)
- `do_not_contact` (tenant_id, teléfono normalizado, motivo, fecha)
- `solutions` (id, nombre, URLs de app y video, condición comercial, sectores) — hoy ReservasIA y Tiendly; el catálogo pasa de código a datos para poder sumar más soluciones sin programar
- `usage_ledger` (tenant_id, servicio, unidades, costo, fecha)

## 4. Hoja de ruta por fases

| Fase | Entrega | Valor |
|---|---|---|
| 0. Preparación | Capa `repositories`, esquema de eventos, pruebas automáticas básicas, CI | Migrar sin riesgo |
| 1. Backend base | Proyecto en la nube, Auth, `tenants`/`memberships`, RLS, sincronización de leads y eventos; **importar lo que ya hay en localStorage** | Datos seguros y entre dispositivos |
| 2. Servidor de integraciones | Proxy de Places/PageSpeed/Gemini, cuotas y `usage_ledger` | Llaves protegidas, costos por tenant |
| 3. Campañas y trazabilidad | `campaigns`, secuencias, métricas (enviados, respuestas, demos), lista «no contactar» compartida | Marketing medible |
| 4. SaaS | Registro de organizaciones, roles, planes y límites, facturación, panel de administración | Producto multitenant |
| 5. Envío automatizado (opcional) | WhatsApp Business Platform: plantillas aprobadas, estado de entrega y respuestas por webhook | Trazabilidad real de WhatsApp |

## 5. Decisiones que necesitamos tomar

1. **Plataforma de backend.** Recomendación: una con Postgres + Auth + RLS + funciones en el servidor (por ejemplo Insforge, que mencionaste antes, o Supabase). Es lo más rápido para llegar a multitenant sin operar servidores.
2. **Cumplimiento.** Colombia: Ley 1581 (datos personales) y reglas de contacto comercial. Con datos de terceros guardados en servidor hay que definir aviso de privacidad, retención y baja.
3. **WhatsApp.** El envío por `wa.me` es manual (sin riesgo de bloqueo, sin trazabilidad). La API oficial exige plantillas aprobadas y consentimiento. Conviene decidir si se aspira a eso en la fase 5.
4. **Modelo comercial del SaaS.** Planes por usuarios, búsquedas/mes o leads guardados (define los límites de la fase 4).

## 6. Siguiente paso propuesto

Empezar por la **Fase 0 + Fase 1** en una rama: capa de repositorios, esquema SQL con RLS, autenticación y sincronización de leads/eventos, manteniendo la app actual funcionando (modo local) hasta que la migración esté probada.

## 7. Estado de la Fase 0 (hecha)

La Fase 0 prepara el terreno sin cambiar lo que ve el usuario:

| Pieza | Dónde | Qué resuelve |
|---|---|---|
| Capa de almacenamiento | `src/services/storage.ts` | Un solo punto de lectura/escritura; nunca lanza; adaptador intercambiable (`setStorageAdapter`). |
| Registro de claves | `src/services/storageKeys.ts` | Todas las claves guardadas, en un lugar; es el inventario de lo que migrará al backend. |
| Repositorios | `src/repositories/` | Contratos (`types.ts`) que la app usa para leads, historial, búsquedas, «no contactar», perfil, cuota, ajustes y eventos. Hoy los cumple el navegador (`local.ts`); en la Fase 1 los cumplirá el backend con `setRepositories()`. |
| Aviso de cambios | `src/repositories/changeBus.ts` | `onChange()` avisa cada vez que se guarda una colección: es donde se engancha la sincronización. |
| Eventos de dominio | `src/domain/events.ts`, `src/services/eventLog.ts` | Cada hecho (guardar, contactar, responder, cambiar de etapa, bloquear, proponer, buscar) queda como evento inmutable con `id`, `tenantId` y `actorId` (hoy nulos). Será la tabla `lead_events`. |
| Capa de IA | `src/services/ai/` | Gemini y OpenRouter detrás de una interfaz; al llegar el backend solo cambia `callOnce()`. |
| Pruebas y CI | `src/__tests__/`, `.github/workflows/ci.yml` | `npm test`, `npm run lint` y `npm run build` en cada pull request. Una prueba de arquitectura impide volver a usar `localStorage` fuera de la capa de almacenamiento. |

**Lo que NO cubre la Fase 0 (a propósito):** autenticación, base de datos, organizaciones (tenants) reales, y proteger las claves (`GEMINI_API_KEY` del `.env` sigue incrustada en el navegador hasta que haya servidor intermediario). Las interfaces de repositorio son síncronas porque la app es local-first; en la Fase 1 el backend se integra con un repositorio local que sincroniza en segundo plano usando `onChange`, sin volver asíncrona toda la app.

**Cómo agregar un dato nuevo:** declarar su clave en `storageKeys.ts`, accederlo por un repositorio (o por `readJson/writeJson` si es solo estado de interfaz), y registrar sus hechos con `recordActivityEvent`. No se usa `localStorage` directamente.

## 8. Fase 1 · Supabase (código listo, falta crear el proyecto)

**Decisión:** Supabase (Postgres + Auth + RLS). **Estado:** el código está en el repositorio y es opcional; sin `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` la app funciona exactamente igual que antes (solo local, sin descargar nada de Supabase). El proyecto en Supabase **aún no está creado** y el esquema SQL **aún no se ha ejecutado** contra una base real.

| Pieza | Dónde |
|---|---|
| Esquema con RLS (organizaciones, miembros, negocios, listas, eventos) | `supabase/migrations/0001_radar_init.sql`, pasos en `supabase/README.md` |
| Cliente (carga bajo demanda) y almacén remoto | `src/backend/supabase.ts` |
| Fusión entre dispositivos | `src/backend/merge.ts` |
| Motor de sincronización local-first | `src/backend/sync.ts` |
| Cuenta (correo y contraseña) | `src/backend/account.ts`, `src/components/ajustes/AccountCard.tsx` |

**Cómo sincroniza:** la app sigue leyendo y escribiendo en el navegador; el motor escucha `onChange`, agrupa los cambios (1,5 s) y los sube; al abrir sesión trae lo de otros dispositivos. Si el servidor falla, no se pierde nada local y se avisa.

**Reglas de fusión:**
- *Negocios guardados:* por negocio, gana el más reciente; al quitar uno queda una «lápida» para que se quite también en los demás dispositivos; si se vuelve a guardar después, se conserva.
- *Historial, búsquedas y «no contactar»:* se unen sin perder nada. Un bloqueo nunca se pierde (por eso quitarlo en un dispositivo no lo quita en otro todavía).
- *Perfil y ajustes de mensajes:* gana el cambio más reciente; volver a guardar lo mismo no cuenta como cambio.
- *Eventos:* solo se agregan; el servidor ignora duplicados por id.

**Nunca se sube:** la clave de Google (`quota`), las claves de IA, el texto de reseñas ni los horarios de Google Places.

**Cada usuario nuevo** recibe su propia organización (trigger `handle_new_user`); la estructura ya soporta equipos (`memberships`) cuando se defina el modelo de planes.

**Pendiente en la Fase 1:** crear el proyecto y aplicar el SQL; probar el flujo real (registro, inicio de sesión, dos dispositivos); servidor intermediario para Gemini/Places (Edge Functions) que saque las claves del navegador; WhatsApp oficial; planes.
