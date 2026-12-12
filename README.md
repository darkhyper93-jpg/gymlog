GYMLOG — DOCUMENTO MAESTRO DEL PROYECTO

Este archivo es la fuente de verdad de la app. Resume qué es, para quién, con qué está hecha,
cómo está organizada, qué endpoints tiene, en qué estado está y qué falta. Si abrís un chat
nuevo o volvés en otra sesión, leer esto te pone al día en dos minutos. (Nombre "gymlog" es
provisional, podés cambiarlo.)


══════════════════════════════════════════════════════════════════════════════
1. QUÉ ES Y QUÉ PROBLEMA RESUELVE
══════════════════════════════════════════════════════════════════════════════

Una app personal para registrar lo que cargo en el gimnasio en cada ejercicio, sesión a
sesión, y poder comparar lo que realmente hice contra lo que la rutina decía.

El dolor real: hoy no tengo registro de los pesos, series, reps y RIR que hago. No me acuerdo
qué levanté la vez pasada, así que no sé qué tengo que superar, y cuando me desvío de la rutina
(por ejemplo, en vez de 4x8-10 hice 3x8 porque estaba cansado) eso se pierde. Lo parcheo con la
memoria o notas sueltas.

La solución mínima: anotar rápido lo que hice hoy en cada ejercicio y, al hacerlo, ver al lado
lo que hice la última vez (y mi objetivo). Eso convierte una libreta en una herramienta de
progreso.


══════════════════════════════════════════════════════════════════════════════
2. PARA QUIÉN Y CÓMO SE USA
══════════════════════════════════════════════════════════════════════════════

Usuario: yo (proyecto personal; eventualmente mi mejor amigo).

Contexto de uso: parado en el gimnasio, entre serie y serie, desde el celular, con una mano.
Por eso la decisión de diseño que manda sobre todo lo demás es MOBILE-FIRST: botones grandes,
y cargar una serie tiene que ser cuestión de dos o tres toques. La velocidad de carga es la
prioridad número uno de la interfaz.


══════════════════════════════════════════════════════════════════════════════
3. PRINCIPIOS (POR QUÉ ESTÁ HECHA ASÍ)
══════════════════════════════════════════════════════════════════════════════

· Núcleo primero, postre después. El V1 es login → acción → resultado y nada más. Toda idea
  "cool" extra se manda al freezer hasta que el núcleo funcione y se use.
· Construido por mí para aprender. El objetivo no es solo tener la app, es entender cada parte
  para poder leerla, cambiarla y debuggearla yo mismo. La IA es asistente, no jefe.
· Estructura proporcional al tamaño. Como es una app chica, NO se usan tres capas por entidad
  (controller/service/repository) como en proyectos grandes. Se mantiene liviano: una conexión
  a la base y un archivo de rutas por entidad.
· Un solo stack, sin cambiarlo. Se elige un stack conocido y no se anda saltando de tecnología.


══════════════════════════════════════════════════════════════════════════════
4. ALCANCE
══════════════════════════════════════════════════════════════════════════════

Entra en el V1:
· Lista de ejercicios: ver, agregar, editar (nombre y objetivo) y borrar.
· Cada ejercicio tiene un objetivo en texto opcional (ej. "4x8-10 RIR2").
· Registrar la sesión de hoy: elegir un ejercicio y cargar series (peso, reps, RIR).
· Al registrar, ver el objetivo y lo que se hizo la última vez en ese ejercicio.
· Login simple para que la app sea mía y ande desde el celu.

Queda FUERA del V1 (postre, para más adelante):
· Rutina semanal estructurada por día y comparación automática planeado vs real.
· Gráficos de progreso por ejercicio.
· Records / PRs, plantillas, timer de descanso.
· Gamificación.
· Compartir con otra persona / multiusuario completo.

Post-V1 — V2 (rama v2-postre, 2026-06-24):
· [x] Rutinas personalizadas con sub-días: Routine → RoutineDay → ejercicios ordenados.
· [x] Timer de descanso por ejercicio: Exercise.restSeconds, timer SVG en RegisterScreen.
· [x] Gráficos de progreso: SVG sin dependencias, 3 métricas (Top set / Volumen / 1RM est.).
· [x] PRs auto-detectados + toast de celebración: peso máximo y 1RM Epley en POST /sets.
· [x] Logros: 10 logros estáticos evaluados server-side, desbloqueados al cargar series.

Post-V2 — autorregulación (rama feat/subir-bajar-peso, 2026-07-01):
· Predicción de carga por ejercicio (doble progresión + RIR: subir/mantener/bajar) y
  detección de meseta con sugerencia de semana de descarga (deload), **por rutina**.
· Toggle `Routine.autoDeloadEnabled` (default OFF); solo se puede activar si todos los
  ejercicios de la rutina tienen al menos un peso registrado (guard server-side).
· Todo es sugerencia de solo lectura: el motor y los endpoints de análisis NUNCA
  escriben en la base ni tocan el plan. Ver detalle en `.claude/plans/subir-bajar-peso.md`.


Cronómetro y multi-delete (rama feat/cronometro-y-multidelete, 2026-09-01):
· Sección de cronómetro propia, accesible con un icono en el header desde cualquier pantalla.
  Absorbe el ajuste "Descanso entre ejercicios" que vivía suelto en MacrosScreen.
· El arranque automático al cargar una serie pasa a ser un toggle (default ON): sigue siendo
  lo único que funciona sin tocar la pantalla entre serie y serie, pero ahora se puede apagar.
· Presets de duración por usuario, sincronizados vía API (tabla TimerPreset).
· Al confirmar un import, cada restSeconds distinto de null se guarda como preset si no
  existía ya uno con ese valor exacto.
· Modo selección en Ejercicios para borrar varios de una (N DELETE en paralelo).


══════════════════════════════════════════════════════════════════════════════
5. STACK (CON QUÉ ESTÁ HECHA)
══════════════════════════════════════════════════════════════════════════════

Frontend (carpeta web/, en marcha):
· React 19 con Vite (herramienta de desarrollo rápida).
· Tailwind CSS v4 (plugin @tailwindcss/vite, tokens de diseño centralizados en @theme),
  mobile-first.
· URL de la API por env (VITE_API_URL, default http://localhost:4000).

Backend (ya en marcha, carpeta api/):
· Node.js (v24) + TypeScript.
· Express 5 como framework del servidor HTTP.
· tsx para correr TypeScript en desarrollo sin compilar a mano (script "dev": tsx watch).
· Módulos ESM ("type": "module" en package.json).

Base de datos:
· Prisma como ORM (el traductor entre el código y la base). Versión fijada en 6.x —
  IMPORTANTE: no subir a Prisma 7, que cambia el formato (config nuevo y cliente en otra
  carpeta) y rompe esta configuración.
· Una sola base: PostgreSQL en Supabase, que es la de producción (el schema tiene
  provider = "postgresql"). Al principio se desarrolló con SQLite; ya no se usa.
  IMPORTANTE: no correr `prisma db push` ni migraciones sin el OK del dueño (ver CLAUDE.md).

Infraestructura / herramientas:
· Git + GitHub para versionar el código.
· Render para desplegar el backend y el frontend cuando llegue el momento.
· Editor: VS Code. Terminal: PowerShell en Windows.

Convención de respuestas de la API: todas devuelven un "envelope" uniforme,
{ "success": true, "data": ... } cuando sale bien.


══════════════════════════════════════════════════════════════════════════════
6. MODELO DE DATOS (LAS TABLAS)
══════════════════════════════════════════════════════════════════════════════

Definido en api/prisma/schema.prisma.

Exercise (un ejercicio)
· id          — identificador único (cuid, generado solo)
· name        — nombre del ejercicio
· target      — objetivo en texto, opcional (ej. "4x8-10 RIR2")
· muscleGroup — grupo muscular para agrupar en secciones (String?, validado en backend).
· restSeconds — segundos de descanso objetivo para el timer; null = sin preferencia. [V2]
· createdAt   — fecha de creación
· sets        — relación: series hechas
· routineItems — relación: apariciones en días de rutina [V2]

WorkoutSet (una serie concreta hecha)
· id         — identificador único
· exerciseId — a qué ejercicio pertenece
· date       — cuándo se hizo
· weight     — peso (número con decimales)
· reps       — repeticiones (entero)
· rir        — RIR, opcional (entero)
· createdAt  — fecha de creación

User (para el login)
· id           — identificador único (cuid)
· username     — usuario, único
· passwordHash — contraseña hasheada con bcrypt
· createdAt    — fecha de creación

Routine (rutina personalizada) [V2]
· id, name, userId, order, createdAt
· days — lista de RoutineDay (ordenados por order)
· autoDeloadEnabled — Boolean, default false [autorregulación]. Activa las sugerencias de
  carga/deload de solo lectura para ESTA rutina. Solo se puede activar si todos los
  ejercicios de la rutina tienen ≥1 serie con peso (guard server-side en PATCH /routines/:id).

RoutineDay (día dentro de una rutina) [V2]
· id, name, routineId, order
· exercises — lista de RoutineDayExercise (ordenados por order)

RoutineDayExercise (ejercicio asignado a un día de rutina) [V2]
· id, routineDayId, exerciseId, order
· exercise — Exercise embebido (include del backend)
· plannedSets  Int?    — series planeadas [importar-rutinas]
· plannedReps  String? — reps como texto, conserva rangos "8-10" [importar-rutinas]
· plannedRir   String? — RIR objetivo como texto "1-2" [importar-rutinas]
· restSeconds  Int?    — descanso entre series en segundos, override por ítem [importar-rutinas]
· note         String? — aclaración del ejercicio (tempo, "drop set"…) [importar-rutinas]

TimerPreset (preset de duración del cronómetro) [cronometro]
· id, userId, seconds (Int), source ('manual' | 'import'), createdAt
· @@unique([userId, seconds]) — un usuario no puede tener dos presets con el mismo valor.
  Ese unique es lo que hace cierto el "si ya existe ese tiempo, no hacer nada" del import:
  sin él, dos imports simultáneos con el mismo descanso pasarían los dos el check y
  duplicarían el preset.
· Vive en la base y NO en localStorage porque los presets tienen que verse iguales desde el
  celular, la web y el escritorio; localStorage es por navegador y por dispositivo.

UserAchievement (logro desbloqueado) [V2]
· id, userId, key (clave del logro estático en achievements.ts), unlockedAt
· @@unique([userId, key]) — no se pueden duplicar logros

Regla: cascades transitivos — borrar User elimina todo lo suyo. Aislamiento estricto por
userId en todos los endpoints.


══════════════════════════════════════════════════════════════════════════════
7. API (ENDPOINTS)
══════════════════════════════════════════════════════════════════════════════

Ya implementados (probados de punta a punta):
· GET    /health               — chequeo de que el server está vivo
· GET    /exercises            — lista todos los ejercicios (más nuevo primero).
                                 Incluye setsCount (series registradas) para que el
                                 borrado múltiple pueda avisar qué se lleva la cascada.
· POST   /exercises            — crea un ejercicio { name, target?, muscleGroup, restSeconds? }
· PATCH  /exercises/:id        — edita nombre, objetivo, grupo o restSeconds de un ejercicio
· DELETE /exercises/:id        — borra un ejercicio (y sus series, por cascade)
· POST   /sets                 — registra una serie; devuelve { set, prs, achievements } [V2]
· GET    /exercises/:id/last   — devuelve la última sesión de un ejercicio
· GET    /exercises/:id/sets   — historial de series de un ejercicio

Login (tabla User + bcrypt + JWT, sin refresh tokens):
· POST   /auth/register        — crea usuario { username, password } y devuelve { token }
· POST   /auth/login           — valida { username, password } y devuelve { token }

Rutinas [V2]:
· GET    /routines             — tus rutinas con días y ejercicios anidados
· POST   /routines             — crea rutina { name }
· PATCH  /routines/:id         — renombra/reordena { name?, order? }
· DELETE /routines/:id         — borra rutina (cascade)
· POST   /routines/:id/days    — agrega día { name }
· PATCH  /routine-days/:dayId  — renombra/reordena día
· DELETE /routine-days/:dayId  — borra día
· POST   /routine-days/:dayId/exercises    — agrega ejercicio al día { exerciseId }
· PATCH  /routine-day-exercises/:itemId    — reordena item { order }
· DELETE /routine-day-exercises/:itemId    — quita ejercicio del día

Grupos musculares custom [importar-rutinas]:
· GET    /muscle-groups        — built-in ∪ los custom del usuario
· POST   /muscle-groups        — crea un grupo custom { name }
· DELETE /muscle-groups/:id    — borra un grupo custom

Peso corporal, macros y export [V3]:
· GET    /body-weight          — historial de peso corporal del usuario
· POST   /body-weight          — registra un peso { weight, date? }
· DELETE /body-weight/:id      — borra un registro
· GET    /export               — descarga todos los datos del usuario

Notificaciones push [V3]:
· GET    /push/subscription    — estado de la suscripción del usuario
· POST   /push/subscribe       — guarda/actualiza la suscripción { endpoint, keys, notifyTime }
· DELETE /push/subscribe       — elimina la suscripción
· POST   /push/send-daily      — lo llama el cron externo; NO usa JWT, exige el header
                                 x-cron-secret === CRON_SECRET (sin esa env responde 503)

Importar rutinas [importar-rutinas]:
· POST   /import/parse         — extrae texto de archivo o texto pegado, llama a Gemini y devuelve preview JSON (NO guarda nada)
· POST   /import/commit        — persiste la rutina confirmada en transacción (dedup ejercicios, crea rutina+días+ítems con plan)
  Errores de /import/parse: 400 (sin texto/tipo no soportado) · 413 (>50 000 caracteres) ·
  422 (archivo corrupto o salida del LLM inválida) · 503 (falta GEMINI_API_KEY) ·
  504 (Gemini superó los 90s) · 502 (Gemini saturado o error real, ya con un reintento hecho)

Cronómetro [cronometro]:
· GET    /timer-presets        — presets del usuario, ordenados por duración
· POST   /timer-presets        — crea { seconds }; IDEMPOTENTE: si ya existe ese valor
                                 devuelve el que ya estaba (200) en vez de fallar
· DELETE /timer-presets/:id    — borra un preset propio

Logros [V2]:
· GET    /achievements         — todas las defs + estado desbloqueado del usuario

Autorregulación [autorregulación] (todos de solo lectura, cero escrituras en /analysis):
· PATCH  /routines/:id                    — (extendido) también acepta { autoDeloadEnabled }
                                             con el guard de activación (ver §11)
· GET    /analysis/exercise/:id           — sugerencia subir/mantener/bajar para el ejercicio
· GET    /analysis/routine/:id/deload     — estado de meseta/deload de la rutina (global)

Todos validan el input externo y devuelven el envelope { success, data } (o
{ success: false, error } con el status correcto, vía handler de error central).


══════════════════════════════════════════════════════════════════════════════
8. ESTRUCTURA DE CARPETAS
══════════════════════════════════════════════════════════════════════════════

gymlog/
├── api/                      backend (Express 5 + TypeScript + Prisma)
│   ├── prisma/
│   │   └── schema.prisma     definición de las tablas (provider postgresql)
│   ├── src/
│   │   ├── server.ts         arma Express, trust proxy, cors, json, monta las rutas
│   │   ├── db.ts             la conexión a Prisma (export const prisma)
│   │   ├── http.ts           HttpError + ok(): el envelope { success, data }
│   │   ├── auth.ts           register/login, requireAuth, getUserId
│   │   ├── time.ts           helpers de día local Uruguay (el server corre en UTC)
│   │   ├── exercises.ts      · sets.ts · routines.ts · muscle-groups.ts
│   │   ├── achievements.ts   · body-weight.ts · export.ts · push.ts
│   │   ├── import.ts         subida de archivos + extracción de texto
│   │   ├── analysis.ts       motor puro de autorregulación + endpoints read-only
│   │   ├── lib/llm.ts        prompt + llamada a Gemini + schemas Zod del preview/commit
│   │   └── *.test.ts         tests con node --test (npm test)
│   ├── .env                  secretos locales (NO se sube; ver .env.example)
│   ├── package.json          dependencias y los scripts "dev" y "test"
│   └── tsconfig.json         config de TypeScript
└── web/                      frontend (React 19 + Vite + Tailwind v4)
    └── src/
        ├── main.tsx · App.tsx    estado de tab/subView (sin router, a propósito)
        ├── index.css            tokens de diseño en @theme (colores, tipografía)
        ├── api/                 una función tipada por entidad; client.ts desempaqueta
        │                        el envelope y adjunta el JWT
        ├── hooks/               un hook de datos por entidad
        ├── components/          pantallas y UI (ui.tsx = Modal, StateView, Spinner…)
        ├── timer/               contexto del timer de descanso, preferencias por
        │                        dispositivo (timerSettings.ts) y formato de duración
        └── sw.ts                service worker (PWA)

Regla: un archivo de rutas por entidad, sin controller/service/repository. Ver §3.


══════════════════════════════════════════════════════════════════════════════
9. CÓMO CORRERLO EN LOCAL
══════════════════════════════════════════════════════════════════════════════

Requisitos: Node instalado. En PowerShell, una sola vez, permitir scripts:
    Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned

Backend (dentro de api/):
· Instalar dependencias (solo la primera vez):  npm install
· Crear/actualizar la base a partir del schema:  npx prisma db push   (es PRODUCCIÓN: solo con OK del dueño)
· Levantar el server:                            npm run dev   (queda en http://localhost:4000)
· Ver la base con interfaz visual (opcional):    npx prisma studio

Importante: usar DOS terminales. Una corre el server (npm run dev) y queda ocupada; la otra
para comandos sueltos (probar endpoints, prisma, etc.). Los comandos de herramientas como
Prisma van con npx (no npm).


══════════════════════════════════════════════════════════════════════════════
10. ESTADO ACTUAL Y ROADMAP
══════════════════════════════════════════════════════════════════════════════

Todo lo de abajo está EN PRODUCCIÓN y en uso (Render + Supabase). `main` es la rama viva; las
ramas de feature ya están mergeadas.

V1 — núcleo:
· [x] Backend Express + TypeScript, Prisma, envelope { success, data } y handler de error central.
· [x] Ejercicios: crear, listar, editar, borrar (con grupo muscular).
· [x] Series y "última vez": POST /sets, /last, historial; agrupado por día LOCAL (no UTC).
· [x] Login (User + bcrypt + JWT), datos aislados por usuario en TODOS los endpoints.
· [x] Frontend React + Vite + Tailwind v4, mobile-first, 4 estados en cada pantalla.
· [x] Rediseño visual V2 (Stitch portado al stack, tokens centralizados en index.css).
· [x] Deploy: backend y frontend en Render, Postgres en Supabase. UptimeRobot mantiene la API
      despierta. Verificado de punta a punta desde el celular.

V2 — rutinas y postre (rama v2-postre, mergeada):
· [x] Rutinas personalizadas con sub-días (Routine → RoutineDay → RoutineDayExercise).
· [x] Timer de descanso SVG sin dependencias.
· [x] Gráficos de progreso SVG (Top set / Volumen / 1RM estimado).
· [x] PRs auto-detectados (peso máximo y 1RM Epley) + toast de celebración.
· [x] Logros: 10 logros estáticos evaluados server-side.
· [x] Navegación de 4 tabs sin router (bottom-nav en mobile).

V3 — adiciones (rama v3-adiciones, mergeada):
· [x] Peso corporal (BodyWeight) con su pantalla y gráfico.
· [x] Macros + agua diaria (Mifflin-St Jeor, cálculo en el cliente).
· [x] Notificaciones push (Web Push + VAPID), disparadas por cron externo con CRON_SECRET.
· [x] Export de datos del usuario.

Importar rutinas (rama feat/importar-rutinas, mergeada):
· [x] Subida de txt / pdf / docx / xlsx / xls / csv (5 MB máx) o texto pegado.
· [x] Extracción a JSON con Gemini (gemini-2.5-flash) vía REST, key solo en el backend.
· [x] Preview editable antes de guardar; commit transaccional con dedup de ejercicios.
· [x] Plan por ítem de rutina (plannedSets/Reps/Rir/restSeconds/note) — modelo B2.

Ejercicio simple + grupos custom (rama fix/import-docx-min y siguientes, mergeada):
· [x] Exercise = solo nombre + grupo muscular; el plan vive en el ítem de rutina.
· [x] Grupos musculares personalizados por usuario (modelo MuscleGroup + router).
· [x] El import infiere el grupo, editable en el preview.

Autorregulación (rama feat/subir-bajar-peso, mergeada):
· [x] Motor puro en analysis.ts (suggestLoad + detectStall), testeado con node --test.
· [x] Endpoints GET /analysis/* de SOLO LECTURA, scopeados por userId.
· [x] Toggle Routine.autoDeloadEnabled (default OFF) con guard server-side de activación.
· [x] Frontend: sugerencia por ejercicio + banner de deload. Nada se auto-aplica.

Endurecimiento de producción (rama fix/prod-hardening, 2026-09-01):
· [x] `trust proxy` en Express: sin esto req.ip era la IP del proxy de Render y el rate limit
      de /auth era un único bucket global (cualquiera podía dejar el login caído para todos).
· [x] Import: causa del 502 identificada y corregida (ver §11).
· [x] JWT_SECRET con fail-fast en producción; el server no arranca con el secreto de dev.
· [x] npm audit: web 8 high → 3, api 5 high → 3 (las que quedan son de build, ver §11).
· [x] Tests del parseo de import (restToSeconds + defaults de los schemas): 31 tests en total.

Pendiente / próximo:
· [ ] Deploy de fix/prod-hardening (Render NO auto-deploya: hay que dispararlo a mano).
· [ ] PWA: queda ÚLTIMA de todo, cuando el resto esté estable.
· [ ] Opcional, anotado y NO hecho: tokenVersion para revocar JWT (hoy un token filtrado vale
      30 días sin forma de matarlo), y RLS de Supabase (no aplica: la Data API está apagada).


══════════════════════════════════════════════════════════════════════════════
11. DECISIONES Y NOTAS IMPORTANTES
══════════════════════════════════════════════════════════════════════════════

· Prisma fijado en 6.x. La 7 cambió la config (archivo prisma.config.ts) y genera el cliente
  en una carpeta custom (src/generated/prisma), lo que rompe el import estándar desde
  @prisma/client. Si alguna vez aparece ese problema: borrar prisma.config.ts y src/generated,
  dejar el generador como provider = "prisma-client-js" sin "output", y correr prisma db push.
· SQLite en desarrollo por simplicidad; PostgreSQL en producción. El cambio es casi una línea
  en el datasource del schema.
· Windows: PowerShell bloquea scripts por defecto; se habilita con Set-ExecutionPolicy
  (CurrentUser, RemoteSigned). El comando npm es un script, por eso fallaba antes.
· El cliente de Prisma hay que generarlo (prisma generate, que db push corre solo); si el
  server dice "@prisma/client did not initialize yet", es eso.
· Usar dos terminales (una para el server, otra para comandos) y npx para herramientas.
· El puerto del backend se lee de la variable de entorno PORT (default 4000). En local queda
  en 4000; en producción (Render) la plataforma lo inyecta. Útil además para correr en otro
  puerto si el 4000 está ocupado: en PowerShell, $env:PORT='4100'; npm run dev.
· Manejo de errores centralizado: los handlers validan y tiran HttpError (src/http.ts); un
  middleware de error en server.ts arma { success: false, error } con el status. Express 5
  propaga el rechazo de las promesas async hasta ese middleware.
· Frontend sin router: con dos pantallas (lista de ejercicios / registrar hoy) alcanza un
  estado de vista en App.tsx; un router sería sobre-ingeniería para el tamaño de la app.
· "Última vez" y "series de hoy" se calculan en el cliente agrupando el historial
  (GET /exercises/:id/sets) por día LOCAL, no UTC: entrenar es un evento local y agrupar por
  UTC partiría una sesión nocturna en dos días. La referencia a superar es el día previo más
  reciente; el alta de series es optimista con rollback si el POST falla.
· Grupo muscular: lista fija de 8 (espalda, hombro, pecho, piernas, triceps, biceps, antebrazo,
  trapecio) validada en el backend; se guarda como String? (no enum, porque SQLite no los soporta
  en Prisma) y nullable para no romper ejercicios ya cargados (caen en la sección "Otros"). La
  fuente de verdad de las claves/labels del frontend está en web/src/muscleGroups.ts. Al sumar un
  grupo hay que tocar dos lugares: MUSCLE_GROUPS en api/src/exercises.ts y en web/src/muscleGroups.ts
  (no hace falta db push porque el campo es String?).
· "Columnas separadas" por grupo: en celular las secciones van apiladas (mobile-first; columnas
  lado a lado no entran en ancho de teléfono) y a md+ pasan a 2-3 columnas ensanchando solo la
  vista de lista. El registro queda siempre angosto para enfocar una cosa a la vez.
· Rediseño visual (UI generada con Google Stitch y portada a mano al stack): se mantuvieron los
  tokens centralizados en web/src/index.css (se sumó --color-accent #e47014 para el RIR y
  --color-surface-lowest para pills/inputs hundidos). Solo presentación: no se tocó la lógica ni
  los endpoints. Se descartaron del output de Stitch las features fuera de alcance (bottom-nav,
  pantalla "Progreso", ajustes) por no estar en el V1. Iconos siguen siendo SVG inline (Lucide),
  no se sumó la fuente de iconos de Material que traía el export. El alta/edición de ejercicios
  pasó a un Modal (web/src/components/ui.tsx) y el selector de grupo muscular a una grilla de
  pills (radio) para tocar de un toque en el celu.
· Login: tabla User + bcrypt (hash de password) + JWT (sin refresh tokens). El middleware
  requireAuth protege /exercises y /sets; un 401 en el frontend limpia el token y vuelve al
  login. Las variables van en api/.env: JWT_SECRET (firma del token) y se cargan con dotenv.
  En dev hay un secreto de fallback; en producción (Render) JWT_SECRET es obligatorio.
· Datos separados por usuario: Exercise tiene userId (relación con User, onDelete Cascade) y
  TODOS los endpoints filtran por el usuario del token (requireAuth deja req.userId; los
  handlers usan getUserId()). Pedir un ejercicio ajeno devuelve 404 (no se filtra que existe).
  WorkoutSet no tiene userId propio: su dueño es el del ejercicio (POST /sets valida que el
  ejercicio sea tuyo). Antes esto era single-user (datos compartidos); se cambió a multiusuario
  real a pedido para que cada cuenta tenga su propio registro.
· [V2] Rutinas con sub-días: Routine → RoutineDay → RoutineDayExercise. El aislamiento es
  transitivo: RoutineDay se verifica comprobando que su rutina sea del usuario (join); igual
  RoutineDayExercise. Ordenamiento manual con campo order (entero); reordenar = PATCH en orden,
  sin drag&drop (mobile-first con botones ↑/↓).
· [V2] Timer de descanso: Exercise.restSeconds (Int?) guarda el objetivo de descanso del
  ejercicio. Al cargar una serie exitosa en RegisterScreen, el timer RestTimer arranca solo con
  ese valor. Timer SVG (anillo de progreso) sin dependencias externas, con controles grandes
  (play/pausa, reset, ±15s, presets).
· [V2] PRs auto-detectados en POST /sets: antes de insertar la serie se calculan maxWeight y
  best1RM (Epley: weight*(1+reps/30)) del historial previo; tras insertar se comparan y se
  devuelve { set, prs: { weightPR, oneRmPR }, achievements }. El frontend muestra un toast.
· [V2] Logros: definiciones estáticas en api/src/achievements.ts (10 logros: first-workout,
  workouts-N, streak-N, volume-Nk, first-pr). Motor evaluate(stats) server-side. POST /sets
  desbloquea logros nuevos y los devuelve en el payload. GET /achievements devuelve todas las
  defs + estado desbloqueado. AchievementsScreen muestra grilla con tarjetas desbloqueadas
  (realzadas) y bloqueadas (atenuadas con candado).
· [V2] Navegación de 4 tabs sin router (mismo patrón que V1): estado tab + subView en App.tsx.
  NavBar (bottom en mobile, top en desktop), icono+label, activo en text-brand. Registro sigue
  siendo sub-vista que se abre al tocar ejercicio (desde Ejercicios o desde un día de rutina).
· [V2] Gráficos de progreso: ProgressChart SVG sin librerías externas. Agrupa series por día
  local (reutiliza localDayKey de useRegister). 3 métricas: Top set (peso máximo del día),
  Volumen (Σ weight×reps), 1RM estimado (máximo del día). ProgressScreen: selector de
  ejercicio con búsqueda + detalle con PR cards + toggle de métrica + gráfico.
· [importar-rutinas] Parseo con LLM: Google Gemini (gemini-2.5-flash) vía REST directo con
  fetch nativo (Node 24) — sin SDK, fiel al espíritu "app chica". Key solo en el backend
  (GEMINI_API_KEY), nunca en el frontend. Modelo B2: campos planeados en RoutineDayExercise
  (todos nullable, sin pérdida de datos). Dedup de ejercicios por nombre case-insensitive,
  scopeado por userId. El preview es humano antes de crear nada — nada se guarda sin confirmación.
· [autorregulación] Ciclo reactivo por rendimiento, NO por tiempo: no hay semanas fijas ni
  fecha ancla; el deload se sugiere cuando el motor detecta meseta (mejor set/1RM estimado sin
  mejorar en `window` sesiones). Cero estado de tiempo persistido.
· [autorregulación] El feature es **por rutina**, no por usuario: `Routine.autoDeloadEnabled`
  (default OFF). El guard de activación (en PATCH /routines/:id) cuenta los ejercicios DE ESA
  rutina (los distintos ejercicios de sus días) sin ninguna serie con peso registrado; si falta
  ≥1, responde 400 listando cuáles. Desactivar nunca se bloquea.
· [autorregulación] Motor puro en api/src/analysis.ts (sin Prisma/Express, testeable con
  node --test): `est1RM` centralizado ahí (api/src/sets.ts lo importa; el frontend mantiene su
  propia copia porque no hay paquete compartido api/web), `suggestLoad` (doble progresión + RIR,
  minSessions=3, increment=2.5kg, degrada sin RIR bajando confidence) y `detectStall` (ventana=3
  sesiones sin mejora → sugiere deload −10 a −20%).
· [autorregulación] Nada se auto-aplica: tanto la sugerencia de carga por ejercicio como la de
  deload son SOLO sugerencias detrás del toggle. Los endpoints GET /analysis/* son de solo
  lectura (scopeados por userId, findFirst({id, userId}) anti-IDOR) y ni ellos ni el motor
  escriben en la base ni tocan los targets del plan. El deload es global por rutina (un aviso),
  no por ejercicio. Sello constante en la UI: "Sugerencia — vos decidís".


· [hardening] `trust proxy = 1` en server.ts. Render pone un proxy adelante: sin esto Express
  ignora X-Forwarded-For, req.ip es la IP interna del proxy (la MISMA para todos) y el rate
  limit de /auth deja de ser por usuario para volverse un único bucket global de 20 intentos
  cada 15 min — cualquiera podía quemarlo y dejar el login caído para todos. Es 1 y NO true a
  propósito: con true, Express toma la IP más a la izquierda del header, que el cliente
  falsifica para evadir el rate limit.
· [hardening] Causa del 502 del import, medida (no supuesta). Los logs de prod solo mostraban
  AbortError: abortábamos nosotros, Gemini nunca fallaba. Midiendo la MISMA request contra el
  free tier salieron 27.5s, 46.2s, 61.5s y 68.2s: la latencia la domina la cola del free tier,
  NO el tamaño del documento. Con un tope de 30s el import fallaba de a ratos por diseño.
  Tres cambios: (a) presupuesto de 90s para toda la operación; (b) thinking apagado
  (thinkingConfig.thinkingBudget = 0) — medido en 0 tokens de thinking y misma extracción, es
  trabajo que no aportaba nada; (c) el prompt pide OMITIR las claves ausentes en vez de
  mandarlas en null, lo que bajó la salida de 6983 a 4092 tokens (−41%) extrayendo los mismos
  90 ejercicios. Eso es seguro porque cada campo del schema Zod tiene .default(null), y hay
  tests que lo fijan (src/llm.test.ts).
· [hardening] Un reintento único ante 429/5xx de Gemini, compartiendo el mismo presupuesto de
  90s (no 90s por intento). El free tier devuelve 503 "high demand" de forma transitoria y eso
  llegaba al usuario como un 502 indistinguible de un error real.
· [hardening] JWT_SECRET con fail-fast: en producción el server NO arranca si la env falta o si
  es el valor de dev que está publicado en el repo. Antes caía silenciosamente al fallback, que
  era la única brecha real que marcaba ANALISIS-IDEAS-Y-SEGURIDAD.md (Parte 3-A).
· [hardening] npm audit al 2026-09-01: web 8 high → 3, api 5 high → 3. Las 6 que quedan son
  todas de BUILD, no de runtime: sharp/@vite-pwa/assets-generator (taparlas exige bajar
  vite-plugin-pwa a 0.18.2, que rompe la PWA) y deepmerge-ts vía el CLI de Prisma (taparla
  exige bajar Prisma a 6.12.0). Se decidió NO correr `npm audit fix --force` por eso.
· [hardening] `xlsx` movido del paquete npm (abandonado, con prototype pollution y ReDoS sin
  fix) al tarball oficial de SheetJS: "xlsx": "https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz".
  Era la única vulnerabilidad que corría en RUNTIME sobre archivos subidos por el usuario. La
  API es idéntica (XLSX.read + sheet_to_csv), verificado. OJO: el build de Render tiene que
  poder alcanzar cdn.sheetjs.com.
· [hardening] gemini-2.5-flash-lite ya NO está disponible para cuentas nuevas (404 de la API),
  así que no es una alternativa para abaratar/acelerar el import.

· [cronometro] Presets en la base, no en localStorage. El requisito era que se
  sincronicen entre celular, web y escritorio, y localStorage no puede hacerlo: es por origen
  y por navegador. De ahí la tabla TimerPreset. El resto de la config del timer (posición del
  widget, estado de la cuenta, toggle de arranque automático y el descanso entre ejercicios)
  SÍ sigue en localStorage: son preferencias por dispositivo, no datos del usuario.
· [cronometro] POST /timer-presets es idempotente: si ya existe un preset con ese valor
  devuelve el existente en vez de tirar 409. Así el auto-guardado del import y el alta manual
  usan el mismo camino sin que el cliente tenga que preguntar antes si existe.
· [import] La transacción de /import/commit estaba haciendo ~2 idas y vueltas POR EJERCICIO
  (findFirst + create) más un create por ítem. Con una rutina de 4 días × 8 ejercicios eran
  más de 60 roundtrips contra el pooler de Supabase y se comía el timeout de 5s de Prisma:
  P2028 "Transaction not found", o sea que NINGÚN import de tamaño real llegaba a cerrar.
  Ahora el paso 1 son 3 queries fijas (traer los ejercicios del usuario, cruzarlos en memoria,
  createMany de los que faltan) y los ítems entran en un solo createMany. Medido después del
  arreglo: 5,7s en caliente, así que además se subió el timeout a 20s (maxWait 10s) porque el
  default seguía quedando corto con la base en otro continente.
· [import] El tope de presets que puede sumar un solo import es 12 (MAX_PRESETS_POR_IMPORT).
  El rango 5..3600 acota cada valor pero no cuántos entran: con los topes del preview
  (14 días × 40 ejercicios) un commit armado a mano podía meter 560 presets y dejar la grilla
  del cronómetro inservible, con borrado de a uno. Se ordena antes de cortar para que
  sobrevivan los descansos cortos, que son los que se usan de verdad.
· [cronometro] Al cerrar sesión el hook de presets vacía la lista. Sin eso, si en el mismo
  navegador entra otro usuario, ve los presets del anterior hasta que resuelve el GET.
· [cronometro] El auto-guardado de presets del import corre DENTRO de la transacción de
  /import/commit, con createMany({ skipDuplicates: true }). No cambia la respuesta del
  endpoint (sigue devolviendo la rutina) para no romper el frontend: la pantalla del
  cronómetro recarga sus presets sola.
· [cronometro] El arranque automático quedó como toggle con default ON, no eliminado. Era la
  única parte de la app que funciona sin tocar la pantalla justo cuando estás entre serie y
  serie con una mano; sacarlo del todo era una regresión de UX disfrazada de simplificación.
· [cronometro] Los presets se borran desde un modo "Editar" de la grilla, NO con long-press
  como decía el diseño original. El long-press pelea con el menú contextual de iOS Safari y no
  tiene camino de teclado; el toggle "Editar / Listo" es descubrible y accesible.
· [cronometro] Los presets se cargan UNA vez en App y bajan por prop al widget flotante y a la
  sección de cronómetro. Con un hook por componente serían dos GET por arranque y dos listas
  que se desincronizan al agregar o borrar un preset.
· [cronometro] El widget flotante pasó a tener la fila de presets con scroll horizontal: los
  presets ahora son N (vienen de la base) y ya no entran repartiéndose el ancho. −15s y +15s
  quedan fijos a los costados.
· [multi-delete] Se resuelve con N DELETE /exercises/:id en paralelo (Promise.allSettled),
  sin endpoint batch: reusa el endpoint que ya existe y su scoping por userId. Si alguno
  falla, se informa cuáles y se recargan los que sí se borraron. El confirm dejó de ser el
  confirm() nativo porque tiene que decir cuántas SERIES se llevan en cascada, que es la
  consecuencia real y el navegador no la puede mostrar.
· [multi-delete] El borrado de a UNO usa el mismo modal de confirmación que el múltiple. Si el
  desglose de series hace falta para borrar tres, hace igual de falta para borrar uno; mantener
  el confirm() nativo en ese camino dejaba la mitad de los borrados sin la advertencia.

══════════════════════════════════════════════════════════════════════════════
12. DEPLOY (PRODUCCIÓN: SUPABASE + RENDER)
══════════════════════════════════════════════════════════════════════════════

Objetivo: backend y frontend en Render, base Postgres en Supabase. Variables sensibles por
entorno (nunca en el código). Pasos:

A) Base de datos (Supabase)
   1. Crear proyecto en supabase.com. Guardar la contraseña de la base.
   2. Project Settings → Database → Connection string → URI. Copiar la URL (postgresql://...).
   3. En api/prisma/schema.prisma cambiar el datasource:  provider = "postgresql"
      (en dev queda "sqlite"; es la única línea que cambia entre dev y prod).
   4. Con DATABASE_URL apuntando a Supabase:  npx prisma db push   (crea las tablas).

B) Backend (Render → Web Service, raíz: api/)
   - Build command:  npm install --include=dev && npx prisma generate
   - Start command:  npx prisma db push && npx tsx src/server.ts
     (--include=dev porque tsx/prisma son devDependencies y Render setea NODE_ENV=production,
      que por defecto las saltearía.)
   - Variables de entorno:
       DATABASE_URL  = (Supabase, pooler puerto 6543, con ?pgbouncer=true) — runtime de la app
       DIRECT_URL    = (Supabase, conexión directa puerto 5432) — la usa db push en el build
       JWT_SECRET    = (valor largo y aleatorio, distinto al de dev)
       CORS_ORIGIN   = (la URL pública del frontend, ej. https://gymlog-web.onrender.com)
       GEMINI_API_KEY = (key de Google AI Studio — https://aistudio.google.com/apikey)
                        Obligatoria para /import/parse. Sin ella el endpoint devuelve 503.
       VAPID_PUBLIC_KEY  = (npx web-push generate-vapid-keys) — notificaciones push
       VAPID_PRIVATE_KEY = (idem; la privada NUNCA sale del backend)
       CRON_SECRET   = (valor largo y aleatorio) — lo manda el cron externo en el header
                       x-cron-secret a POST /push/send-daily. Sin esta env el endpoint
                       responde 503 y no ejecuta nada.
     PORT lo inyecta Render solo.
     NODE_ENV=production lo setea Render solo, y es lo que activa el fail-fast de JWT_SECRET:
     si esa variable no está cargada, el deploy muere al arrancar con un error explícito.
     Verificá que JWT_SECRET esté seteada en Render ANTES de desplegar este cambio.

C) Frontend (Render → Static Site, raíz: web/)
   - Build command:    npm install && npm run build
   - Publish directory: dist
   - Variables de entorno:
       VITE_API_URL = (la URL pública del backend, ej. https://gymlog-api.onrender.com)
       VITE_VAPID_PUBLIC_KEY = (la MISMA clave pública VAPID del backend; si no coinciden, el
                                navegador rechaza la suscripción a notificaciones)
     (Vite la incrusta en el build; si cambia, hay que volver a buildear.)

D) Orden y verificación
   - Primero el backend (para tener su URL) → setear VITE_API_URL en el front → buildear front
     → setear CORS_ORIGIN en el back con la URL del front. Probar registro/login y registrar
     una serie desde el celular contra producción.

Nota: ya está preparado en el código — CORS lee CORS_ORIGIN, el puerto lee PORT, los secretos
salen de .env (ver api/.env.example). Falta solo crear las cuentas y pegar las credenciales.
