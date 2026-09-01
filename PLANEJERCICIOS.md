
```markdown
# Plan — Ejercicio simple + plan por ítem de rutina + grupos musculares personalizados + import con grupo

## Context

Hoy un **Exercise** mezcla dos cosas que no deberían vivir juntas: su identidad (nombre + grupo
muscular) y su *plan* (objetivo `target` y `restSeconds`). Eso obliga a duplicar "el mismo
ejercicio" cuando se hace distinto en dos rutinas. La decisión tomada:

1. **Ejercicio = solo nombre + grupo muscular.** Saco `target` y `restSeconds` del form.
2. **El plan vive en el ítem de rutina** (`RoutineDayExercise` ya tiene
   `plannedSets/plannedReps/plannedRir/restSeconds/note`). Se edita por ítem desde un **modal**
   en la rutina. El PATCH `/routine-day-exercises/:itemId` (hoy solo acepta `order`) se extiende.
3. **Timer de descanso** entre series arranca con el `restSeconds` del **ítem de rutina** cuando
   se registra desde una rutina; suelto no arranca solo. Dejo de leer `exercise.restSeconds`.
4. **Grupos musculares personalizados** per-usuario (sincronizados por cuenta vía API, no
   compartidos): modelo + router nuevos. El conjunto válido de `muscleGroup` pasa a ser
   *built-in ∪ custom del usuario*. Borrado desde la "x" en el selector del form.
5. **Import**: la IA infiere el grupo principal restringido a *built-in ∪ custom*; editable en
   el preview; el commit valida y setea `muscleGroup` en los ejercicios **nuevos**.

Columnas `Exercise.target` y `Exercise.restSeconds` **quedan en la base sin tocar** (sin
migración, sin uso). Nuevo modelo `MuscleGroup` **sí** requiere migración (`db push`, DIRECT_URL).

Decisiones de UX confirmadas: borrado de grupos custom **en el selector del form**; edición de
plan por ítem en **modal**; grupo inferido en import **editable en el preview**.

Stack/reglas: Prisma 6, TypeScript sin `any` injustificado, mobile-first, envelope
`{ success, data }`, 4 estados (cargando/vacío/error/datos). Fuente de verdad: README.md.

---

## Convenciones del repo a respetar (ya existentes — reusar, no reinventar)

- Backend auth/scoping: `getUserId(req)` (`api/src/auth.ts`) + `prisma.…findFirst({ where: { id, userId } })` para ownership; transitivo con filtros anidados (`day: { routine: { userId } }`).
- Envelope: `ok(res, data, status?)` y `throw new HttpError(status, msg)` (`api/src/http.ts`); el handler central de `server.ts` arma `{ success:false, error }`.
- Montaje de routers: `app.use('/path', requireAuth, router)` en `api/src/server.ts`.
- Frontend client: `apiRequest<T>(path, { method, body })` (`web/src/api/client.ts`) ya adjunta JWT y desempaqueta el envelope.
- Grupos built-in frontend: `web/src/muscleGroups.ts` (`MUSCLE_GROUPS` [{key,label}], `muscleGroupLabel(key)` → "Otros" si null, raw key si desconocido). **Para custom, key === name, así que `muscleGroupLabel` ya muestra el name solo (no requiere cambio para mostrarlos).**
- Patrón de modales en `RoutinesScreen.tsx`: union `ModalState` + `setModal`, JSX al final (~líneas 896-959).

---

## FASE A — Backend: modelo + router de grupos musculares

### A1. Schema Prisma — modelo `MuscleGroup`
**Archivo:** `api/prisma/schema.prisma`
- Agregar modelo:
  ```prisma
  model MuscleGroup {
    id        String   @id @default(cuid())
    user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
    userId    String
    name      String
    createdAt DateTime @default(now())

    @@index([userId])
  }
  ```
- Agregar la relación inversa en `User`: `muscleGroups MuscleGroup[]`.
- **No** tocar `Exercise.target`/`Exercise.restSeconds`.
- Migración: `cd api && npx prisma db push` usando **DIRECT_URL (5432)** + `npx prisma generate`.
- **Aceptación:** `npx prisma db push` corre sin error; `MuscleGroup` aparece en el cliente generado.

### A2. Router `muscle-groups.ts`
**Archivo nuevo:** `api/src/muscle-groups.ts`
- `export const muscleGroupsRouter = Router()`. Importar `prisma`, `getUserId`, `HttpError`, `ok`.
- **Exportar también la lista built-in y un helper de validación reusable** (única fuente backend):
  - Mover/centralizar `MUSCLE_GROUPS` (las 10 keys) acá y exportarla:
    `export const BUILTIN_MUSCLE_GROUPS = [...] as const;`
  - `export async function getAllowedMuscleGroups(userId: string): Promise<Set<string>>` → built-in ∪ `name`s de los `MuscleGroup` del usuario (case-sensitive en el set, comparación case-insensitive en dedup/validación: ver abajo).
  - `export function normalizeMg(s: string): string` → `s.trim().toLowerCase()` (para dedup/validación case-insensitive).
- Validación de `name`: `typeof name === 'string'`, `trim()` 1..30 chars. Tira `HttpError(400, …)`.
- Endpoints (todos `getUserId(req)`, envelope `ok`):
  - **GET `/`** → `prisma.muscleGroup.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } })`.
  - **POST `/`** body `{ name }`:
    1. valida name (trim 1..30);
    2. dedup case-insensitive: rechazar (`HttpError(409, 'Ese grupo ya existe')`) si `normalizeMg(name)` coincide con (a) alguna key built-in o (b) algún `name` custom existente del usuario (traer los del usuario y comparar normalizado);
    3. crear y devolver el registro (status 201).
  - **DELETE `/:id`**:
    1. `findFirst({ where: { id, userId } })` → 404 si no es tuyo;
    2. en `$transaction`: poner en `null` el `muscleGroup` de los `Exercise` del usuario que apuntan a ese grupo (`prisma.exercise.updateMany({ where: { userId, muscleGroup: grupo.name }, data: { muscleGroup: null } })`), luego `prisma.muscleGroup.delete({ where: { id } })`;
    3. `ok(res, { id })`.
- **Aceptación:** GET vacío → `{success:true,data:[]}`; POST duplicado (built-in o propio, distinta capitalización) → 409; DELETE de id ajeno → 404; DELETE propio → los ejercicios de ese grupo quedan con `muscleGroup: null` (caen en "Otros"); todo scopeado por `userId`.

### A3. Montar el router
**Archivo:** `api/src/server.ts`
- Importar `muscleGroupsRouter` y agregar en el bloque protegido:
  `app.use('/muscle-groups', requireAuth, muscleGroupsRouter);`
- **Aceptación:** `GET /muscle-groups` con token responde 200; sin token 401.

### A4. Validar `muscleGroup` contra built-in ∪ custom en exercises
**Archivo:** `api/src/exercises.ts`
- Borrar la copia local de `MUSCLE_GROUPS` y `isMuscleGroup`; importar `BUILTIN_MUSCLE_GROUPS`, `getAllowedMuscleGroups`, `normalizeMg` desde `./muscle-groups`.
- `parseCreateBody`/`parseUpdateBody` ya no pueden validar `muscleGroup` sincrónicamente (necesitan el set del usuario). Refactor:
  - Que las funciones de parseo **devuelvan el `muscleGroup` como string crudo** (validando solo que sea string no vacío en create; string en update) y muevan la validación contra el conjunto al handler `async`, donde está `userId`.
  - En **POST `/`** y **PATCH `/:id`**: tras `getUserId`, `const allowed = await getAllowedMuscleGroups(userId)`; validar `muscleGroup` (si viene) con comparación **case-insensitive** vía `normalizeMg`, pero **guardar el valor canónico** del conjunto permitido (la key built-in tal cual, o el `name` custom tal cual existe en DB) para no guardar variantes de capitalización. Si no mapea → `HttpError(400, 'muscleGroup inválido')`.
  - Mantener: en create `muscleGroup` requerido; en update opcional (y el resto de la lógica de `name`/`target`/`restSeconds` intacta — `target`/`restSeconds` siguen aceptándose por compatibilidad aunque el form ya no los mande).
- **Aceptación:** crear ejercicio con un grupo custom propio funciona; con un grupo custom de **otro** usuario → 400; con built-in → 400 solo si no existe; capitalización distinta de un grupo válido se normaliza al canónico guardado.

> Dependencias: A4 depende de A2 (helpers exportados). A1 antes de todo lo demás.

---

## FASE B — Backend: plan por ítem de rutina (PATCH extendido)

### B1. Extender PATCH `/routine-day-exercises/:itemId`
**Archivo:** `api/src/routines.ts` (handler actual ~líneas 239-257)
- Aceptar, además de `order` (que sigue válido y opcional), los campos de plan:
  `plannedSets` (int 1..30 | null), `plannedReps` (string 1..? trim | null), `plannedRir` (string trim | null), `restSeconds` (int 0..3600 | null), `note` (string trim | null).
- Validación explícita por campo (mismo estilo que `exercises.ts`): cada campo es opcional; `null` limpia; tipos correctos o `HttpError(400, …)`. Exigir **al menos un campo** presente (order o alguno de plan).
- Construir `data` solo con los campos presentes (no mandar `undefined` salvo para "no tocar").
- Mantener **la misma verificación de propiedad transitiva**: `findFirst({ where: { id: itemId, day: { routine: { userId } } } })` → 404; luego `update` con `include: { exercise: true }`; `ok(res, updated)`.
- **Aceptación:** PATCH con `{ plannedSets: 4, plannedReps: '8-10', plannedRir: '1-2', restSeconds: 90, note: '…' }` actualiza y devuelve el ítem con `exercise` incluido; PATCH a un `itemId` de otra cuenta → 404; valores inválidos → 400; `{ order }` solo sigue funcionando (reorder no se rompe).

---

## FASE C — Backend: import infiere y setea grupo muscular

### C1. LLM: pedir y validar `muscleGroup`
**Archivo:** `api/src/lib/llm.ts`
- `extractRoutine(text, allowedGroups: string[])`: nueva firma que recibe el conjunto permitido (built-in ∪ custom) y lo **inyecta en el prompt** (`EXTRACTION_PROMPT`): agregar campo `muscleGroup` por ejercicio, con instrucción de elegir **uno solo** de la lista provista (pasar la lista textual) o `null` si no aplica; mantener "no inventar".
- Agregar `muscleGroup: z.string().nullable()` a `LlmExerciseSchema` y a `plannedExerciseBase` (→ `PreviewExerciseSchema` y `CommitExerciseSchema`).
- Post-LLM: validar `muscleGroup` contra `allowedGroups` con `normalizeMg`; si no mapea → `null`. Devolver el valor canónico.
- **Aceptación:** `extractRoutine` devuelve cada ejercicio con `muscleGroup` ∈ allowed ∪ {null}.

### C2. Import parse/commit
**Archivo:** `api/src/import.ts`
- **parse** (`POST /import/parse`): tras `getUserId`, `const allowed = [...await getAllowedMuscleGroups(userId)]`; pasarlo a `extractRoutine(text, allowed)`. El preview ya incluye `muscleGroup` por ejercicio.
- **commit** (`POST /import/commit`): el `CommitExerciseSchema` ahora trae `muscleGroup`. Re-validar server-side contra `getAllowedMuscleGroups(userId)` (defensa: el cliente pudo tocar el valor); inválido → `null`.
  - En la resolución de ejercicios (hoy crea con `{ name, userId }`): **solo en el create** agregar `muscleGroup` (canónico o null). **Si el ejercicio ya existía, NO sobrescribir** su `muscleGroup` (no pisar categorización previa del usuario). Documentar con comentario `// DECISIÓN:`.
- **Aceptación:** importar una rutina nueva crea ejercicios con `muscleGroup` inferido válido; ejercicios preexistentes conservan su grupo; un `muscleGroup` no permitido enviado por el cliente cae en null.

---

## FASE D — Frontend: API + tipos + hook de grupos

### D1. Tipos
**Archivo:** `web/src/types.ts`
- Agregar `export type MuscleGroup = { id: string; name: string; createdAt: string };`
- Agregar `muscleGroup: string | null` a `ImportExercise` (para el preview editable).

### D2. API client de grupos
**Archivo nuevo:** `web/src/api/muscleGroups.ts`
- `listMuscleGroups(): Promise<MuscleGroup[]>` → GET `/muscle-groups`.
- `createMuscleGroup(name): Promise<MuscleGroup>` → POST `/muscle-groups` body `{ name }`.
- `deleteMuscleGroup(id): Promise<{ id }>` → DELETE `/muscle-groups/:id`.
- Todo vía `apiRequest`.

### D3. Hook `useMuscleGroups`
**Archivo nuevo:** `web/src/hooks/useMuscleGroups.ts`
- Espejo de `useExercises`: estado `groups`, `status: 'loading'|'error'|'ready'`, `error`, `reload`, `add(name)`, `remove(id)`. Optimista o reload tras la mutación (consistente con el repo).
- **Aceptación:** expone la lista custom + acciones; 4 estados cubiertos por el consumidor.

### D4. Extender API de routine-day-exercise
**Archivo:** `web/src/api/routines.ts`
- Cambiar `updateDayExercise` para aceptar un patch parcial:
  `updateDayExercise(itemId, patch: { order?: number; plannedSets?: number|null; plannedReps?: string|null; plannedRir?: string|null; restSeconds?: number|null; note?: string|null })` → PATCH con `body: patch`.
- Mantener el reorder (que llama con `{ order }`) funcionando.
- **Aceptación:** firma tipada; el call existente de reorder sigue compilando (ajustar a `{ order }` si hace falta).

### D5. Hook `useRoutines` — mutación de plan
**Archivo:** `web/src/hooks/useRoutines.ts`
- Importar `updateDayExercise` y agregar `editItemPlan(routineId, dayId, itemId, patch)`: llama la API y patchea el árbol local con el ítem devuelto (usar `mapRoutine`/`mapDay` existentes). Exponerlo en el return.
- **Aceptación:** editar el plan de un ítem refleja en el estado sin recargar todo; rollback/refetch en error (patrón existente).

---

## FASE E — Frontend: ExerciseForm (solo nombre + grupo, con custom + crear/borrar)

### E1. Sacar `target` y `restSeconds` del form
**Archivo:** `web/src/components/ExerciseForm.tsx`
- Eliminar los inputs **Objetivo (target)** y **Descanso (restSeconds)** y su estado/parseo/envío.
- `initial` y `onSubmit` quedan con `{ name, muscleGroup }` (sacar `target`/`restSeconds` de las firmas).
- **Aceptación:** el form solo muestra Nombre + selector de grupo; `canSubmit = name.trim() !== '' && muscleGroup !== ''`.

### E2. Selector con built-in + custom + "+ Crear grupo" + borrar custom
**Archivo:** `web/src/components/ExerciseForm.tsx` (+ recibe props nuevas de su padre)
- El form recibe del padre: `customGroups: MuscleGroup[]`, `onCreateGroup(name): Promise<MuscleGroup>`, `onDeleteGroup(id): Promise<void>`.
- El grid de pills mapea **built-in (`MUSCLE_GROUPS`) + custom** (value = key built-in o `name` custom).
- Cada pill custom tiene una **"x" chica** → confirm ("Esto manda los ejercicios de ese grupo a 'Otros'") → `onDeleteGroup(id)`; si el grupo borrado estaba seleccionado, limpiar selección.
- Pill final **"+ Crear grupo"** → input inline (o prompt mínimo) → valida 1..30 → `onCreateGroup(name)` → seleccionarlo. Manejar error (duplicado 409) mostrando mensaje.
- **Aceptación:** crear un grupo lo agrega y lo selecciona; borrar uno lo saca; built-in siempre presentes; mobile-first (pills grandes, pocos toques).

### E3. Cablear el padre (ExercisesScreen)
**Archivo:** `web/src/components/ExercisesScreen.tsx`
- Usar `useMuscleGroups()` y pasar `customGroups/onCreateGroup/onDeleteGroup` a cada render de `ExerciseForm` (alta y edición).
- En `initial` de edición, sacar `target`/`restSeconds` (ya no van).
- **Secciones**: extender `groupExercises` para incluir secciones de los grupos **custom** (label = `name`), después de los built-in y antes de "Otros". Reusar el orden built-in; los custom en orden de `createdAt`/alfabético.
- Quitar el Chip de `target` de `ExerciseCard` (o dejar de leer `exercise.target`) — el objetivo ya no es propiedad del ejercicio. Confirmar que la card no rompe sin `target`.
- **Aceptación:** la pantalla agrupa también por grupos custom; 4 estados intactos; sin referencias colgadas a `target`/`restSeconds` del ejercicio.

> `web/src/api/exercises.ts` y `web/src/hooks/useExercises.ts`: quitar `target`/`restSeconds` de los inputs de `add`/`edit` (o dejarlos opcionales sin usar). Preferir limpiarlos para mantener el form como única fuente.

---

## FASE F — Frontend: editar plan por ítem (modal en la rutina)

### F1. Modal de plan + botón en ExerciseRow
**Archivo:** `web/src/components/RoutinesScreen.tsx`
- Agregar a `ExerciseRow` un botón **"editar plan"** (ícono lápiz) junto a Registrar/Quitar, que dispara `setModal({ kind: 'editItemPlan', routineId, dayId, item })` (extender el union `ModalState`).
- Nuevo componente `ItemPlanModal` (mismo patrón visual que `ImportRoutineModal`'s ExerciseRow / NameModal): inputs **Series** (number 1..30), **Reps** (text), **RIR** (text), **Descanso (s)** (number 0..3600), **Nota** (text), prellenados con los valores actuales del ítem. Guardar → `hook.editItemPlan(routineId, dayId, item.id, patch)` (mandar `null` para vacíos). Estados saving/error.
- Renderizar el modal en el bloque JSX de modales (~líneas 896-959).
- **Aceptación:** abrir el modal, editar y guardar actualiza el `formatPlanned` de esa fila al instante; cancelar no cambia nada; error de red muestra mensaje.

### F2. Mostrar plan desde el ítem (ya hace `formatPlanned`)
**Archivo:** `web/src/components/RoutinesScreen.tsx`
- `formatPlanned(item)` ya lee los campos del ítem — sin cambio. Quitar/ajustar el display de `item.exercise.target` en `ExerciseRow` (líneas ~430-431): el objetivo del ejercicio ya no existe como tal; el "plan" se ve por `formatPlanned`. Mantener `muscleGroupLabel(item.exercise.muscleGroup)`.
- **Aceptación:** la fila muestra grupo muscular + `formatPlanned`, sin `exercise.target`.

---

## FASE G — Frontend: timer arranca con restSeconds del ítem

### G1. Threading de `restSeconds` del ítem hasta RegisterScreen
**Archivos:** `web/src/components/RoutinesScreen.tsx`, `web/src/App.tsx`, `web/src/components/RegisterScreen.tsx`
- `onRegister` hoy pasa `item.exercise`. Cambiar la firma para pasar **también el restSeconds del plan del ítem** (o el ítem). Propuesta mínima: `onRegister(exercise, plannedRestSeconds?: number | null)`.
  - `ExerciseRow` (línea ~442): `onRegister(item.exercise, item.restSeconds)`.
  - Propagar el segundo arg por `DaySection → RoutineCard → RoutinesScreen → App.tsx`.
  - En `App.tsx` (`setSubView({ name:'register', exercise })`): agregar `plannedRestSeconds` al subView.
- Registrar un ejercicio **suelto** (desde ExercisesScreen `onSelect(exercise)`): no pasa rest → `plannedRestSeconds` undefined → timer no arranca solo.
- **Aceptación:** registrar desde rutina arranca el timer con el `restSeconds` del ítem; suelto no arranca.

### G2. RegisterScreen usa el rest del plan, no `exercise.restSeconds`
**Archivo:** `web/src/components/RegisterScreen.tsx`
- Props: `{ exercise, plannedRestSeconds?: number | null }`.
- En `handleAddSet`: reemplazar la rama `else if (exercise.restSeconds != null …)` por `else if (plannedRestSeconds != null && plannedRestSeconds > 0) timer.start(plannedRestSeconds)`. Mantener la rama `isLastSet` (rest entre ejercicios, localStorage) igual.
- Sacar el Chip de `exercise.target` del header (ya no existe como propiedad significativa) — o dejar de leerlo.
- **Aceptación:** el timer auto-start depende solo de `plannedRestSeconds`; ya no se lee `exercise.restSeconds` en ningún lado del flujo de registro.

> Nota: los presets manuales del timer (`RestTimer.tsx` `[60,90,120,180]`) y el "rest entre ejercicios" (localStorage, MacrosScreen) **no se tocan**.

---

## FASE H — Import UI: grupo editable en el preview

### H1. ImportRoutineModal — selector de grupo por ejercicio
**Archivo:** `web/src/components/ImportRoutineModal.tsx`
- `emptyExercise()` y `cleanForCommit()`: incluir `muscleGroup: null` / `muscleGroup: ex.muscleGroup ?? null`.
- En el `ExerciseRow` editable del preview: agregar un **select/pills** de grupo (built-in `MUSCLE_GROUPS` + custom de `useMuscleGroups()`), prellenado con el `muscleGroup` que infirió la IA; editable. Opción vacía = "Otros"/null.
- Usar `useMuscleGroups()` dentro del modal (o recibir la lista por props desde el padre que ya lo tenga).
- **Aceptación:** el preview muestra y permite cambiar el grupo de cada ejercicio; lo elegido viaja en el commit; vacío → null → "Otros".

---

## FASE I — Limpieza y auditoría

### I1. Verificación de consistencia
- Grep final: no debe quedar lectura de `exercise.restSeconds` ni `exercise.target` en el flujo de UI (salvo, si se decide, mantener las columnas en `types.ts` como opcionales sin uso). Sin `console.log`. Sin `any` injustificado.
- Confirmar envelope `{ success, data }` en los endpoints nuevos y 4 estados en pantallas nuevas/tocadas (grupos custom, modal de plan, import).

### I2. delta-audit sobre el diff (paso final obligatorio)
- Correr la skill **delta-audit** sobre el git diff. Foco:
  - **IDOR/scoping por `userId`** en los endpoints nuevos de `muscle-groups.ts` (GET/POST/DELETE) y en el PATCH extendido de `routine-day-exercises` (verificación transitiva intacta).
  - **Validación de `muscleGroup`** contra el conjunto permitido (built-in ∪ custom) en create/edit de ejercicio y en import commit (re-validación server-side).
  - **Dedup de grupos** case-insensitive correcto (no duplica built-in ni propios).
  - Envelope intacto, sin fuga de datos de otros usuarios.
- **Aceptación:** delta-audit sin findings críticos (o resueltos).

---

## Orden de ejecución y dependencias

```
A1 (schema+db push) ─► A2 (router+helpers) ─► A3 (montar) ─► A4 (exercises valida)
                                   └─► C1/C2 (import usa helpers)
B1 (PATCH ítem)  ── independiente del bloque A salvo helpers de validación propios
D1 (tipos) ─► D2/D3 (api+hook grupos) ─► E (ExerciseForm/ExercisesScreen)
D4/D5 (api+hook ítem-plan) ─► F (modal plan)
G (timer) depende de B1 (restSeconds del ítem ya editable) y del threading onRegister
H (import UI) depende de C (backend) + D3 (useMuscleGroups)
I (audit) al final
```

Backend primero (A→B→C), probar endpoints con Invoke-RestMethod, luego frontend (D→E→F→G→H), luego I.

---

## Verificación end-to-end

**Backend (Invoke-RestMethod, con token):**
1. `POST /muscle-groups {name:"Glúteos"}` → 201; repetir → 409; `POST {name:"glúteos"}` → 409 (case-insensitive); `POST {name:"pecho"}` → 409 (built-in).
2. `GET /muscle-groups` → lista con "Glúteos".
3. `POST /exercises {name:"Hip thrust", muscleGroup:"Glúteos"}` → 201; con `muscleGroup` inexistente → 400.
4. `DELETE /muscle-groups/:id` → el "Hip thrust" pasa a `muscleGroup:null`.
5. `PATCH /routine-day-exercises/:itemId {plannedSets:4,plannedReps:"8-10",restSeconds:90}` → ítem actualizado; con itemId ajeno → 404.
6. Import: `POST /import/parse` con texto → preview con `muscleGroup` por ejercicio; `POST /import/commit` → ejercicios nuevos con grupo seteado.

**Frontend (mobile viewport):**
1. Crear ejercicio: form solo Nombre + grupo; "+ Crear grupo" funciona y queda seleccionado; "x" borra y manda a "Otros".
2. ExercisesScreen agrupa por built-in + custom + "Otros"; sin objetivo/descanso en la card.
3. En una rutina: "editar plan" abre modal, guardar refleja en `formatPlanned`.
4. Registrar desde rutina con restSeconds del ítem → timer arranca solo; registrar suelto → no.
5. Importar rutina: editar el grupo de un ejercicio en el preview, guardar, verificar el grupo en ExercisesScreen.

**Estados:** verificar cargando/vacío/error/datos en grupos custom, modal de plan e import.

```