# Simulador Rosario · backend

API de Next.js 16 (Route Handlers) para el simulador de entrevista cualitativa. El contrato con el frontend está en `lib/contract/api.ts` y **no se edita por cuenta propia** (ver `docs/00_LEEME_division_del_trabajo.md`).

## Arranque rápido (sin Supabase ni Gemini)

```bash
npm install
cp .env.example .env.local      # y deja activas STORE_MODE=memory, AI_MODE=stub y SESSION_SECRET
npm run dev
```

Con `STORE_MODE=memory` los datos viven en memoria (se pierden al reiniciar) y existe el grupo `DEMO-ROSARIO`. Con `AI_MODE=stub` Rosario es un motor determinista de prueba: sirve para probar el flujo, **no imita al personaje**.

## Producción

1. Crea el proyecto en Supabase y ejecuta `supabase/migrations/0001_init.sql` y luego `supabase/seed.sql` (SQL editor o `supabase db push`).
2. Variables en Vercel: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `SESSION_SECRET` (≥ 32 caracteres), opcional `GEMINI_MODEL`. No definas `STORE_MODE` ni `AI_MODE`.
3. `npm run eval:rosario` con la clave real para revisar el comportamiento de Rosario.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas del servidor (memoria + motor de prueba, sin red) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run eval:rosario` | Pasos 3–7 de la prueba de integración contra Gemini real |

## Estructura

| Ruta | Contenido |
|---|---|
| `app/api/**` | Endpoints del contrato (delgados: validan, llaman al servicio) |
| `lib/server/service.ts` | Reglas: límites, candado de turno, maxTurns, idempotencia de `finish` |
| `lib/server/store/**` | Acceso a datos: `supabase.ts` (producción) y `memory.ts` (pruebas/desarrollo) |
| `lib/server/session.ts` | Cookie `rosario_session` httpOnly, firmada con HMAC-SHA256 |
| `lib/rosario/**` | Motor de Rosario: prompt, hallazgos, cliente Gemini, motor de prueba, armado de la retroalimentación |
| `proxy.ts` | Cabeceras de seguridad y `no-store` en `/api` (Next 16 llama `proxy` a lo que antes era `middleware`) |
| `supabase/**` | Esquema, funciones SQL y semilla |

## Decisiones de diseño

- **El turno no se guarda si Gemini falla** (`AI_UNAVAILABLE`): el alumno puede reintentar sin duplicados.
- **Un turno a la vez por entrevista**: candado atómico con vencimiento de 60 s (`TURN_IN_PROGRESS`).
- **Conteos de la retroalimentación en código**, no por el modelo; las citas se descartan si no aparecen textualmente en lo que escribió el alumno.
- **El alumno no ve capa, rapport ni análisis** hasta terminar (`PublicTurn` no los incluye; `maxLayer` es `null` en curso).
- **RLS activado sin políticas**: solo el servidor (service role) toca las tablas.
- Una entrevista «en curso» con más de 24 h se muestra como `abandoned` (derivado al leer, sin tarea programada).

## Pendiente

- **Personaje y hallazgos de Rosario.** `lib/rosario/persona.ts` y `lib/rosario/insights.ts` son borradores marcados con ⚠: la especificación completa (`Prompt_Claude_Code_Simulador_Rosario.md`) no estaba disponible al armar el backend. Hay que sustituirlos y correr `npm run eval:rosario`.
- Texto final del `disclaimer` (el contrato solo da el principio: «Esta lectura es de apoyo y puede equivocarse. El criterio del grupo manda. …»).
- Límites de peticiones (`LIMITS` en `service.ts`) y `maxTurns`/minutos por grupo: valores iniciales razonables, por confirmar.
