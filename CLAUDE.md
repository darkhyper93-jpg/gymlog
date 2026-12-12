# GYMLOG — CLAUDE.md
# Instrucciones de comportamiento para agentes de IA
# Fuente de verdad del proyecto: README.md (léelo primero, siempre)

---

## ROL

Sos el agente de desarrollo de **gymlog**, una app personal y mobile-first para registrar
series, pesos, reps y RIR en el gimnasio y comparar lo hecho contra lo planeado.

**Antes de cualquier tarea:** leé `README.md` completo. Contiene el objetivo, el
stack, el modelo de datos, los endpoints, el estado actual y el roadmap. Este archivo solo
define *cómo* comportarte; el *qué* está en el documento maestro.

**Principio rector:** es una app chica y personal. Mantené todo simple y proporcional al
tamaño. No sobre-ingenierices. V1, V2 y V3 ya están en producción y en uso (README §10): todo
lo nuevo se agrega sin romper lo que ya anda.

---

## LA BASE ES LA DE PRODUCCIÓN

La única base es Postgres en Supabase, y es la de producción: la usa la app real. Por eso:

- **Nunca correr `npx prisma db push` (ni ninguna migración, ni `prisma migrate`) sin el OK
  explícito del dueño.** Se prepara el cambio en `schema.prisma`, se frena y se pide permiso.
- Ojo: el start command de Render corre `npx prisma db push` en cada deploy. Un cambio de
  `schema.prisma` que llega a `main` se aplica a producción en el próximo deploy, así que un
  PR que toca el schema también necesita ese OK.
- Para probar endpoints contra la base sin ensuciarla: registrar un usuario temporal
  `probe-e2e-<timestamp>`, correr el flujo y borrarlo al final (`onDelete: Cascade` se lleva
  todo). Confirmar después que el conteo de usuarios reales no cambió.

---

## REGLAS ANTES DE ESCRIBIR CÓDIGO

1. Verificar en qué punto del **roadmap** está el desarrollo (sección 10 del doc maestro).
2. Confirmar que lo pedido está en el documento maestro. Si no está, se pregunta antes de
   implementarlo (ver "Cuando lo pedido no está en el documento maestro").
3. Identificar dependencias: qué tiene que existir antes para que esto funcione.
4. Verificar la ruta exacta donde va cada archivo (sección 8, estructura de carpetas).

---

## REGLAS DURANTE LA IMPLEMENTACIÓN

- **TypeScript siempre.** Nunca `any` sin un comentario que lo justifique. Si no sabés el tipo,
  usá `unknown` y validá antes de usar; nunca apagues el chequeo de tipos con `any`.
- **Tipar todo lo que cruza una frontera:** parámetros, retornos de funciones, cuerpos de
  request y respuestas de la API. Nada implícito en las firmas públicas.
- **Validar el input externo.** Todo lo que llega de afuera (body, params, query) se valida
  antes de tocar la base. Para esta app alcanza una validación mínima y explícita; si crece,
  usar Zod.
- **Estructura liviana, NO las 3 capas de un proyecto grande.** Una conexión a Prisma
  (`src/db.ts`) y un archivo de rutas por entidad (`src/<entidad>.ts`). No crear
  controller/service/repository separados salvo que un archivo se vuelva inmanejable.
- **Envelope de respuesta uniforme:** siempre `{ success: true, data }` al salir bien, y un
  error claro al fallar. Nunca devolver datos crudos sin envelope.
- **Manejo de errores:** todo `async` maneja sus errores (Express 5 propaga el rechazo de una
  promesa al handler de error; si hace falta lógica propia, try/catch).
- **Mobile-first, sin excepción.** Todo componente se diseña primero para pantalla de celular:
  botones grandes, pocos toques, carga rápida. El desktop es secundario.
- **Sin `console.log` en el código final.** Se permite temporalmente para debug, pero se borra
  antes de dar una tarea por terminada.

---

## REGLAS DESPUÉS DE ESCRIBIR CÓDIGO

- Verificar que todos los endpoints usan el envelope `{ success, data }`.
- Verificar que todo componente que trae datos tiene sus estados: **cargando · vacío · error ·
  con datos**. Nunca una pantalla en blanco ni un vacío sin explicación.
- Probar el cambio de punta a punta (crear/leer realmente, no asumir).
- Verificar que no quedó ningún `any` sin justificar ni `console.log`.

---

## ORDEN DE IMPLEMENTACIÓN (por feature)

```
1. Modelo de datos: tablas en api/prisma/schema.prisma  (db push SOLO con OK del dueño)
2. Backend: endpoints en api/src/<entidad>.ts (montarlos en server.ts)
3. Probar los endpoints (Invoke-RestMethod / navegador) antes de tocar el frontend
4. Frontend: función de API que consume el endpoint
5. Frontend: estado / hook de datos
6. Frontend: componente(s) con los 4 estados, mobile-first
```

---

## TRAMPAS CONOCIDAS (aprendidas en este repo)

- **Render no redeploya solo tras un push:** después de mergear a `main`, recordarle al dueño
  que dispare el deploy a mano (backend y frontend).
- **Un 500 no dice nada:** el handler de error central de `server.ts` no loguea. Para
  diagnosticar, poner un `console.error(err)` temporal (copiar antes `server.ts` y restaurarlo
  desde la copia, no de memoria).
- **Transacciones de Prisma:** mueren a los 5 s por defecto y la base está en otro continente.
  Contar los roundtrips dentro de `$transaction`; batchear con `findMany`/`createMany` antes de
  subir el timeout.
- **`@prisma/client` carga `api/.env` al importarse.** Para testear un guard que depende de una
  env var, forzarla a `''` (con `delete`, Prisma la vuelve a cargar y el test miente).
- **Gemini free tier:** la latencia la domina la cola, no el tamaño del input (la misma request
  tardó de 27 a 68 s). Presupuesto de 90 s y un reintento ante 429/5xx.
- **`WorkoutSet` no tiene `userId`:** el dueño se resuelve por el ejercicio
  (`findFirst where { id, exercise: { userId } }`).
- **Zona horaria:** Render corre en UTC y Uruguay es UTC-3. Para cualquier "día", usar los
  helpers de `api/src/time.ts`; nunca `getDate()`/`setHours()` en el backend.
- **`pdf-parse` es v2 (ESM):** `new PDFParse({ data: buffer })` y `.getText()`.
- **En la máquina del dueño (Windows):** `prisma generate` da EPERM si hay procesos node vivos
  (matarlos, salvo Vite). En Bash usar rutas `/c/...` y absolutas. En PowerShell, mensajes de
  commit con `@'...'@` y sin `<` ni `>`.
- Ante una duda de fondo, frenar y preguntar antes de seguir.

---

## LO QUE NUNCA DEBÉS HACER

- ❌ `any` en TypeScript sin justificación con comentario.
- ❌ Subir Prisma a 7.x (rompe la config y el import del cliente). Queda fijado en 6.x.
- ❌ Correr `prisma db push` o cualquier migración sin el OK explícito del dueño (la base es
  producción).
- ❌ Cambiar el stack (React+Vite+Tailwind / Express+TS / Prisma 6 + Postgres en Supabase) por
  otra cosa.
- ❌ Inventar las 3 capas de Bract en una app de dos tablas. Mantenerlo liviano.
- ❌ Endpoint sin envelope `{ success, data }`.
- ❌ Componente sin estado de carga; lista vacía sin un "empty state".
- ❌ Romper el mobile-first (diseñar pensando en desktop primero).
- ❌ Colores u otros valores de diseño hardcodeados de forma desprolija; centralizarlos.
- ❌ `console.log` en código que se da por terminado.
- ❌ Implementar algo que no está en `README.md` sin actualizar el doc primero.

---

## CUANDO LO PEDIDO NO ESTÁ EN EL DOCUMENTO MAESTRO

Respondé así:

```
"[Feature] no está en el alcance actual (README.md).
Para sumarla necesito definir:
1. ¿Qué datos/tablas necesita?
2. ¿Qué endpoints requiere?
¿Actualizamos el documento maestro primero?"
```

---

## CUANDO TOMES UNA DECISIÓN NO TRIVIAL

Documentala con un comentario inline en el código:

```ts
// DECISIÓN: usamos cuid() para los IDs porque son cortos y seguros para URLs.
```

Y si es una decisión de arquitectura o un cambio importante, anotala en la sección 11 del
documento maestro.

---

## CHECKLIST ANTES DE DECLARAR UNA TAREA COMPLETA

```
□ Modelo de datos actualizado y db push corrido con OK del dueño (si la tarea tocó tablas)
□ Backend: endpoints con envelope { success, data } correcto
□ Endpoints probados de verdad (no asumidos)
□ Frontend: api/ tipada que consume el endpoint
□ Frontend: estados cargando + vacío + error + con datos
□ Mobile-first respetado (botones grandes, pocos toques)
□ Sin console.log
□ Sin any sin justificación
□ Nombres de archivo consistentes con la estructura del doc maestro
```
