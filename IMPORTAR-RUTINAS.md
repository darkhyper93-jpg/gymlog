GYMLOG — FEATURE: IMPORTAR RUTINAS (desde texto o archivo)

Spec para planificar/ejecutar. Prioridad: ANTES de las features de subir/bajar peso (de hecho la
prepara: si guardamos el plan estructurado, esa feature después sale casi sola).

OBJETIVO
Poder crear una rutina de un saque: el usuario pega texto O sube un archivo (txt, pdf, xlsx/csv)
con su rutina, el sistema lo interpreta a estructura (días → ejercicios, con nombre, series, reps,
RIR, descanso y notas), muestra un PREVIEW editable, y al confirmar registra los ejercicios (los
que falten) Y la rutina con esos ejercicios ya aplicados con sus datos. Lo que esté en el archivo
se importa; lo que falte y sea opcional queda vacío; lo obligatorio que no aparezca se marca como
"no encontrado" para que el usuario lo complete antes de guardar.


══════════════════════════════════════════════════════════════════════════════
DECISIONES DE FONDO (las define el dueño antes de planificar)
══════════════════════════════════════════════════════════════════════════════

DECISIÓN 1 — Motor de parseo: ¿LLM o determinístico?
El nudo de la feature es convertir texto/archivos desordenados en datos estructurados.
· Opción determinística (sin IA): solo soporta formatos ESTRUCTURADOS conocidos (un CSV/Excel con
  columnas fijas: ejercicio, dia, series, reps, rir, descanso, nota; o un formato de texto
  definido). Confiable, gratis, sin dependencias nuevas. PERO no sirve para PDF ni texto libre.
· Opción con LLM: parsea CUALQUIER texto/PDF/Excel a JSON. Es lo que pediste ("textual o
  documentos… PDF…"). Suma una integración con un modelo de IA: API key, costo en tokens por
  import, y validación de la salida.
RECOMENDACIÓN: LLM, porque pediste PDF y texto libre, que no se parsean determinísticamente. Para
abaratar, usar un proveedor con free tier (Gemini API tiene un tier gratis generoso; alcanza de
sobra para imports personales). Es la única decisión que mete una dependencia nueva en gymlog
(hoy la app NO usa ningún LLM ni maneja archivos), así que es la más pesada.

DECISIÓN 2 — Dónde aterrizan series/reps/RIR/descanso/notas (toca el modelo de datos)
Hoy tu rutina NO guarda el plan: `RoutineDayExercise` solo vincula el ejercicio a un día (con
orden). Lo "planeado" vive como texto libre en `Exercise.target` (ej. "4x8-10") y en
`Exercise.restSeconds`. No hay campos para series/reps/RIR/nota POR ejercicio-en-rutina.
· Opción B1 (sin migración): meter lo importado en lo que ya existe — series/reps/RIR como string
  en `Exercise.target` (ej. "4x8-10 RIR2"), descanso → `restSeconds`, notas → al final del target
  o se descartan. Rápido, sin tocar el schema. Contra: pierde estructura (después no podés comparar
  planeado vs real prolijo).
· Opción B2 (con migración): agregar campos planeados a `RoutineDayExercise`: `plannedSets`,
  `plannedReps` (texto, ej. "8-10"), `plannedRir`, `note`, y opcional `restSeconds` por ítem. El
  modelo correcto, y es la BASE de la feature de subir/bajar peso y de planeado-vs-real. Contra:
  migración (db push) + más UI.
RECOMENDACIÓN: B2. Ya vas hacia subir/bajar peso; tener el plan estructurado en la rutina es lo que
hace esa feature fácil después. Es más trabajo ahora pero evita rehacer. (B1 es válido si querés
algo rápido y después migrás.)

DECISIÓN 3 — Dedup de ejercicios
Al importar, si un ejercicio ya existe (mismo nombre del usuario), ¿se reutiliza o se crea otro?
RECOMENDACIÓN: reutilizar por nombre (case-insensitive, trim); si no existe, crear. Evita
duplicados al importar una rutina con ejercicios que ya tenés.


══════════════════════════════════════════════════════════════════════════════
FLUJO PROPUESTO (asumiendo LLM + B2)
══════════════════════════════════════════════════════════════════════════════

1) El usuario entra a "Importar rutina" (botón en RoutinesScreen). Pega texto O sube un archivo
   (txt / pdf / xlsx / csv), con límite de tamaño y validación de tipo.
2) Backend EXTRAE el texto del archivo: pdf → pdf-parse; xlsx/csv → SheetJS/xlsx; txt → directo;
   texto pegado → directo.
3) Backend manda ese texto al LLM con un prompt de extracción que pide JSON ESTRICTO:
   rutina = { name, days: [ { name, exercises: [ { name, plannedSets, plannedReps, plannedRir,
   restSeconds, note } ] } ] }. Reglas para el LLM: usar null en lo que no aparezca; NO inventar
   valores; el nombre del ejercicio es obligatorio (si una fila no tiene nombre claro, marcarla).
4) Backend VALIDA la salida con Zod (forma + topes: máximo de días/ejercicios para no explotar) y
   normaliza. Devuelve la rutina estructurada SIN guardarla todavía (es un preview).
5) Frontend muestra un PREVIEW EDITABLE: días y ejercicios con sus campos; lo que el LLM no
   encontró y es obligatorio (nombre) se resalta como "no encontrado" para que el usuario lo
   complete; lo opcional vacío queda vacío. El usuario edita lo que quiera.
6) Al CONFIRMAR, el frontend manda la rutina final a un endpoint de commit. El backend, en una
   transacción: crea los ejercicios que falten (scopeados por userId, dedupe por nombre), y crea la
   rutina + días + RoutineDayExercise con los campos planeados aplicados.
7) La rutina nueva aparece en la lista, lista para usar.

Campos: obligatorio = nombre del ejercicio (sin eso no se puede crear). Opcionales = series, reps,
RIR, descanso, nota (se importan si están, si no quedan vacíos). Nombre del día: si falta, default
"Día 1", "Día 2"…


══════════════════════════════════════════════════════════════════════════════
ARCHIVOS (aprox, asumiendo LLM + B2)
══════════════════════════════════════════════════════════════════════════════

Backend:
· api/prisma/schema.prisma — campos planeados en RoutineDayExercise (B2) + db push.
· api/src/import.ts (nuevo) — POST /import/parse (extrae texto + llama LLM + valida + devuelve
  preview) y POST /import/commit (crea ejercicios + rutina en transacción, scopeado userId).
· api/src/lib/llm.ts (nuevo) — wrapper del proveedor LLM (key en env), con el prompt de extracción
  y validación Zod de la salida.
· montar el router en server.ts detrás de requireAuth; deps nuevas: pdf-parse, xlsx, y el SDK del
  LLM elegido.
Frontend:
· web/src/api/import.ts — funciones parse(file|text) y commit(routine).
· web/src/components/ImportRoutineModal.tsx (nuevo) — subir/pegar, preview editable, confirmar.
· entrada en RoutinesScreen (botón "Importar rutina").


══════════════════════════════════════════════════════════════════════════════
SEGURIDAD / RIESGOS (y cómo se eliminan)
══════════════════════════════════════════════════════════════════════════════

· IDOR: el commit crea todo scopeado a getUserId(req); jamás confiar en ids del cliente. (igual que
  el resto de la app).
· Salida del LLM malformada o gigante: validar con Zod + topes (máx días/ejercicios/largo de
  campos); si no valida, error claro, no se crea nada.
· Prompt injection desde el documento (un archivo que intente manipular al LLM): riesgo bajo en una
  app personal, pero se mitiga con salida de esquema estricto + validación + el PREVIEW humano antes
  de guardar (nada se crea sin que vos confirmes).
· Subida de archivos: límite de tamaño y validación de tipo (txt/pdf/xlsx/csv); extraer texto de
  forma segura; no ejecutar nada del archivo.
· Costo/tokens del LLM: cap del tamaño de entrada; con Gemini free tier, los imports personales
  salen gratis o casi.
· API key del LLM: solo en el backend (env), nunca en el front.


══════════════════════════════════════════════════════════════════════════════
VERIFICACIÓN
══════════════════════════════════════════════════════════════════════════════

· tsc api y web en 0; build web ok; db push si se eligió B2.
· Importar un texto completo (con todos los campos) → preview correcto → commit → rutina con días y
  ejercicios y datos aplicados.
· Importar un texto incompleto → los opcionales faltantes vacíos, el nombre faltante como "no
  encontrado" y bloqueando el commit hasta completarlo.
· Importar un Excel/CSV y un PDF → mismo resultado.
· Importar una rutina con ejercicios que ya existen → se reutilizan, no se duplican.
· Correr la skill delta-audit sobre el diff (endpoints nuevos: IDOR, validación, manejo de archivo).
· Nada se crea sin pasar por el preview + confirmación.
