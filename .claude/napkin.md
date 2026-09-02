# Napkin Runbook

## Curation Rules
- Re-prioritize on every read.
- Keep recurring, high-value notes only.
- Max 10 items per category.
- Each item includes date + "Do instead".

## Execution & Validation (Highest Priority)
1. **[2026-06-23] DB = prod (Supabase): nunca correr `prisma db push` sin autorización explícita del dueño**
   Do instead: preparar el schema, frenar y pedir OK antes de correr db push o cualquier migración.

2. **[2026-06-23] Render no auto-redeploya tras push**
   Do instead: tras mergear a main, recordarle al dueño que tiene que disparar el deploy a mano (backend Y frontend).

3. **[2026-06-23] Windows: EPERM en `prisma generate` si hay procesos node vivos**
   Do instead: matar todos los procesos node (salvo Vite) y reintentá el generate.

4. **[2026-09-01] Bash SI anda en este repo usando paths estilo /c/Users/... (no C:\Users\...)**
   Do instead: usar Bash con rutas /c/... ; el cwd PERSISTE entre llamadas, asi que un `cd api` de una llamada rompe el `cd api` de la siguiente — pasa rutas absolutas.

5. **[2026-09-02] Un 500 con envelope generico no dice nada: el handler de error central de server.ts NO loguea**
   Do instead: para diagnosticar un 500, patchear temporalmente el handler con un `console.error(err)` y
   restaurarlo desde una copia (`cp server.ts /tmp/bak` antes), no de memoria. Asi aparecio el P2028 del import.

6. **[2026-09-02] Las transacciones de Prisma mueren a los 5s por default y la base esta en otro continente**
   Do instead: contar los roundtrips DENTRO de una `$transaction` antes de darla por buena. Un `findFirst`+`create`
   por item en un loop parece inocente y con datos reales es P2028 "Transaction not found". Batchear con
   findMany/createMany primero, subir el timeout despues (import/commit quedo en 5,7s en caliente).

7. **[2026-09-02] Probar endpoints contra prod se puede sin ensuciar: usuario temporal + deleteMany al final**
   Do instead: registrar `probe-e2e-<timestamp>` por HTTP, correr el flujo completo y borrarlo con prisma
   (onDelete: Cascade se lleva todo). Confirmar despues que el conteo de usuarios reales quedo igual.

## Shell & Command Reliability
1. **[2026-06-30] pdf-parse npm instala v2.x (ESM, clase PDFParse) — NO v1.x**
   Do instead: usar `new PDFParse({ data: buffer })` y `.getText()`, no la funcion de v1 ni subpaths `lib/pdf-parse.js`.

2. **[2026-06-23] Prisma fijado en 6.x — no subir a 7.x**
   Do instead: verificar que package.json tenga `"prisma": "^6.x"` antes de cualquier install o upgrade. La 7.x rompe config e import del cliente.

3. **[2026-06-23] `npx tsc --noEmit` en api/ para typecheck (no build)**
   Do instead: `cd C:\...\api; npx tsc --noEmit` en PowerShell (salida vacía = sin errores).

## Domain Behavior Guardrails
1. **[2026-09-01] `@prisma/client` carga api/.env al evaluarse el modulo, ANTES del cuerpo de quien lo importa**
   Do instead: para testear un guard que depende de una env var, forzarla a '' (dotenv no pisa una clave ya presente) o mover api/.env temporalmente. Si la borras con `delete`, Prisma te la repuebla desde .env y el test miente.

2. **[2026-09-01] La latencia de Gemini free tier la domina la cola, NO el tamano del documento**
   Do instead: no calibrar timeouts por tamano de input — la MISMA request midio 27.5s, 46.2s, 61.5s y 68.2s. Presupuesto de 90s para toda la operacion + un reintento ante 429/5xx (el free tier tira 503 "high demand" seguido).

3. **[2026-06-23] Envelope uniforme: éxito = `ok(res, data)`; error = `throw new HttpError(status, msg)`**
   Do instead: nunca responder con datos crudos; usar siempre ok() y HttpError de api/src/http.ts.

4. **[2026-06-25] Aislamiento WorkoutSet: no tiene userId propio — ownership es transitivo vía exercise**
   Do instead: en DELETE/PATCH /sets/:id usar `findFirst where { id, exercise: { userId } }`.

5. **[2026-06-25] Zona horaria: el servidor (Render) corre en UTC; Uruguay es UTC-3 todo el año**
   Do instead: para cualquier cálculo de "día", usar helpers de api/src/time.ts (localDayKeyMVD, dayBoundsMVD, prevDayKey). Nunca usar date.getDate()/setHours() en el backend.

6. **[2026-06-23] 4 estados obligatorios en cada pantalla: cargando · vacío · error · con datos**
   Do instead: nunca devolver pantalla en blanco; usar StateView/Spinner de ui.tsx.

7. **[2026-06-23] Iconos SVG inline estilo Lucide (viewBox 24, stroke currentColor) — nunca emojis**
   Do instead: agregar al archivo icons.tsx con el componente Base existente.

8. **[2026-06-23] Colores/tipografía SOLO vía tokens de index.css (bg-brand, text-fg, etc.) — nada hardcodeado**
   Do instead: buscar el token apropiado en @theme de web/src/index.css antes de escribir cualquier color.

## User Directives
1. **[2026-09-01] fix/prod-hardening es la rama activa (sin pushear, esperando OK del dueño)**
   Do instead: al aprobarse, merge a main, push, y disparar el deploy a mano en Render (backend Y frontend). Antes de desplegar, verificar que JWT_SECRET este seteada en Render: el fail-fast nuevo tira el arranque si falta.

3. **[2026-06-25] POSTRE y PWA no se tocan sin aprobación explícita; PWA va ÚLTIMA de todo**
   Do instead: cualquier feature de sección 4 del MEJORAS-Y-FIXES.md requiere OK del dueño. La PWA solo cuando todo lo demás esté terminado y estable.

2. **[2026-06-26] Git commit en PowerShell: usar sintaxis @'...'@ con texto simple (sin < ni >)**
   Do instead: mensajes de commit sin caracteres < > ni saltos de línea con heredoc bash; usar @'...'@ multilínea de PowerShell.

4. **[2026-06-23] Frenar ante dudas fundamentales; checkpoints por bloque**
   Do instead: al cerrar cada bloque de trabajo, mostrar resumen y pausar antes de abrir el siguiente.
