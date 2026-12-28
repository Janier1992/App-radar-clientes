# Validación del documento «Buscador de negocios» frente a Radar de Clientes

Estado de cada funcionalidad del documento. «Frontend» significa que se hace sin servidor propio (la fase actual).

## Ya estaba o está integrado

| Funcionalidad del documento | Estado en Radar |
|---|---|
| Buscar por tipo y zona con Places API (New), atajos, «Cargar más», guardar | Ya estaba |
| Orden «de Google» o «más oportunidad» | **Nuevo**: selector en los resultados |
| Oportunidad 0–100 con motivos | Ya estaba (+ cliente misterioso y quejas de atención) |
| Cliente misterioso con cronómetro persistente | **Nuevo** (ficha) |
| Reseñas, quejas de atención y horario (Place Details, a pedido y guardado) | **Nuevo** (ficha) |
| Guion de reunión (llamada, visita, 4 preguntas, 5 objeciones) | **Nuevo** |
| Calculadora de pérdidas y precio recomendado (20–30 %) en la propuesta | **Nuevo** |
| Metas semanales y actividad diaria | **Nuevo** (Historial → Resumen; metas en Ajustes) |
| Dos proveedores de IA (Gemini y OpenRouter), claves y modelos por separado, probar conexión, lista de modelos con buscador, respaldo automático al otro proveedor, reintentos y mensajes de error claros | **Nuevo** (Ajustes → Inteligencia artificial; `src/services/ai/`) |
| «¿Qué app le construyo?» (3 propuestas validadas por código) y prompt completo para Antigravity (datos del negocio puestos por el código, «(por confirmar)», opción de negocio inventado) | **Nuevo** (ficha) |
| Seguimiento, estados, tablero, Excel (.xlsx), Radar de nichos | Ya estaba |

## No se integra (y por qué)

| Funcionalidad | Motivo |
|---|---|
| Descargar y leer la web del negocio desde el servidor (correo, chat, WhatsApp, reservas, móvil) | El navegador lo bloquea (CORS). Hoy lo cubre Gemini con lectura de URL; el análisis propio llega con el backend (Fase 2). |
| Lectura a fondo de 5 páginas, colores y logo para el prompt de demo | Misma razón. Mientras tanto, el prompt marca servicios, precios y equipo como «(por confirmar)». |
| Mensaje de primer contacto escrito por IA con reglas de palabras prohibidas | Radar ya tiene plantillas propias, editables y probadas. Reemplazarlas empeoraría lo que funciona. |
| Servidor Node local, archivos JSON, `.env`, `.command`/`.bat` | Radar es una PWA en Vercel. |
| Estilo editorial, español de España, euros | Radar es de Colombia (COP) con su propio diseño. |

## Arquitectura (preparación para el backend, Fase 0)

- `src/services/storage.ts`: **capa de almacenamiento** con adaptador intercambiable. Los módulos nuevos guardan solo por aquí; cuando llegue el backend se cambia el adaptador sin tocar la lógica. Quedan por migrar los ~12 archivos antiguos que usan `localStorage` directamente.
- `src/services/ai/`: **capa de IA** por proveedor (`aiSettings`, `aiClient`, `aiModels`). Todas las funciones nuevas de IA pasan por `aiJson()`, que valida la respuesta y la repite una vez. Al llegar el backend, solo cambia `callOnce()` para apuntar al servidor y las claves salen del navegador.
- **Aviso de seguridad:** `GEMINI_API_KEY` del `.env` se incrusta en el código que descarga el navegador. Es un respaldo; lo recomendado es pegar la clave en Ajustes (queda solo en tu navegador) y **restringirla por dominio** en Google Cloud.
