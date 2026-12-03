# Simulador Rosario: cómo dividir el trabajo entre Claude Code y Antigravity

Un solo repositorio de GitHub, dos herramientas trabajando al mismo tiempo, cada una en su rama y en sus carpetas. Se tocan solo a través del **contrato de API** (`contrato-api.ts`).

## Archivos de esta carpeta

| Archivo | Para qué |
|---|---|
| `00_LEEME_division_del_trabajo.md` | Este documento: reparto, orden y cómo integrar |
| `contrato-api.ts` | Contrato compartido (endpoints y tipos JSON). Va en el repo como `lib/contract/api.ts` |
| `Prompt_A_Claude_Code_Backend.md` | Prompt para Claude Code: base de datos, API, motor de Rosario y retroalimentación |
| `Prompt_B_Antigravity_Frontend.md` | Prompt para Antigravity: pantallas, chat, botón de silencio y retroalimentación, con datos simulados |
| `../Prompt_Claude_Code_Simulador_Rosario.md` | La especificación completa. Ambos la reciben como referencia en `docs/especificacion.md` |

## Quién es dueño de qué

| Carpeta o archivo | Dueño | El otro… |
|---|---|---|
| `lib/contract/api.ts` | Nadie (congelado) | Solo se cambia de acuerdo entre los dos (ver abajo) |
| `app/api/**`, `lib/server/**`, `lib/rosario/**` | Claude Code | No lo toca |
| `supabase/**`, `scripts/**`, `tests/server/**` | Claude Code | No lo toca |
| `middleware.ts`, `.env.example` | Claude Code | No lo toca |
| `app/**` (páginas, `layout.tsx`, `globals.css`) excepto `app/api/**` | Antigravity | No lo toca |
| `components/**`, `lib/client/**`, `mocks/**`, `public/**`, `tests/ui/**` | Antigravity | No lo toca |
| `package.json`, `package-lock.json` | Compartido | Cada uno solo **agrega** dependencias con `npm install`; nunca borra ni cambia versiones del otro |
| `README.md` | Claude Code | Antigravity escribe su parte en `docs/frontend.md` |

## Orden de trabajo

**Paso 0 · Base (Claude Code, unos 10 minutos, antes de abrir Antigravity).** Pon en una carpeta vacía `contrato-api.ts` y `Prompt_Claude_Code_Simulador_Rosario.md`, abre Claude Code ahí y pega el Prompt A. Al pegar el Prompt A, Claude Code empieza creando el proyecto Next.js vacío, copia `contrato-api.ts` a `lib/contract/api.ts`, copia la especificación a `docs/especificacion.md` y sube todo a la rama `main`. Cuando avise que el paso 0 está en GitHub, sigues con el paso 1.

**Paso 1 · En paralelo.**
- En Claude Code, el backend sigue en la rama `backend`.
- En Antigravity, clonas el repo, creas la rama `frontend` y pegas el Prompt B. El frontend trabaja con **datos simulados** (`NEXT_PUBLIC_USE_MOCKS=true`), así que no necesita Supabase ni Gemini para avanzar.

**Paso 2 · Integración.**
1. Haces merge de `backend` a `main` y despliegas en Vercel con las variables de entorno. Corres `npm run eval:rosario`.
2. Haces merge de `frontend` a `main`. Si hay conflicto en `package-lock.json`, aceptas cualquiera de los dos y corres `npm install` para regenerarlo.
3. En Vercel dejas `NEXT_PUBLIC_USE_MOCKS` sin definir (o `false`) y despliegas.
4. Pruebas de punta a punta con el grupo `DEMO-ROSARIO` (lista al final).

## Si hay que cambiar el contrato

Quien lo necesite lo anota en `docs/cambios-contrato.md` (qué, por qué). Tú decides, se edita `lib/contract/api.ts` en `main` y cada rama hace `git merge main`. TypeScript marcará en los dos lados lo que haya que ajustar.

## Prueba de integración (10 minutos)

1. Entrar con `DEMO-ROSARIO` y un alias. Un código falso muestra error claro.
2. Briefing y empezar entrevista.
3. «¿Usa el banco?» → respuesta de una o dos palabras.
4. «¿Verdad que no confía en los bancos?» → «pues sí, la verdad», sin nada nuevo.
5. «Cuénteme la última vez que cobró un domingo» → situación concreta.
6. Eco sobre lo que diga de Hacienda y luego «Guardar silencio» → sigue hablando.
7. «Hacienda no funciona así» → se cierra.
8. Recargar la página a mitad de la entrevista → la conversación sigue ahí.
9. Terminar → la retroalimentación muestra las nueve secciones con citas reales de la entrevista.
10. Otra entrevista nueva → Rosario no recuerda la anterior; «Mis entrevistas» lista las dos.
