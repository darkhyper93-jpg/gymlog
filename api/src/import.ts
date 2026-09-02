import { Router } from 'express';
import multer from 'multer';
import { PDFParse } from 'pdf-parse';
import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import { prisma } from './db.js';
import { getUserId } from './auth.js';
import { HttpError, ok } from './http.js';
import { extractRoutine, CommitRoutineSchema } from './lib/llm.js';
import { fullInclude } from './routines.js';
import { getAllowedMuscleGroups, normalizeMg } from './muscle-groups.js';
import { presetSecondsFromRoutine } from './timer-presets.js';

export const importRouter = Router();

// ─── Multer ───────────────────────────────────────────────────────────────────

const ALLOWED_EXTS = new Set(['.txt', '.pdf', '.docx', '.xlsx', '.xls', '.csv']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter(_req, file, cb) {
    const ext = file.originalname.toLowerCase().slice(file.originalname.lastIndexOf('.'));
    if (ALLOWED_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(new HttpError(400, 'Tipo de archivo no soportado. Usá txt, pdf, docx, xlsx, xls o csv.'));
    }
  },
});

// ─── Extracción de texto ──────────────────────────────────────────────────────

async function extractText(file: Express.Multer.File | undefined, pastedText: string | undefined): Promise<string> {
  let text: string;

  if (pastedText && pastedText.trim().length > 0) {
    text = pastedText;
  } else if (file) {
    const ext = file.originalname.toLowerCase().slice(file.originalname.lastIndexOf('.'));
    const corruptMsg = 'No se pudo leer el archivo (puede estar corrupto o no tener texto seleccionable); probá con otro archivo o pegá el texto.';
    if (ext === '.pdf') {
      try {
        // pdf-parse v2: clase PDFParse({ data: Buffer }), método getText() → { text }
        const parser = new PDFParse({ data: file.buffer });
        const result = await parser.getText();
        text = result.text;
      } catch {
        throw new HttpError(422, corruptMsg);
      }
    } else if (ext === '.docx') {
      try {
        const { value } = await mammoth.extractRawText({ buffer: file.buffer });
        text = value;
      } catch {
        throw new HttpError(422, corruptMsg);
      }
    } else if (ext === '.xlsx' || ext === '.xls') {
      const wb = XLSX.read(file.buffer, { type: 'buffer' });
      text = wb.SheetNames.map((name) => {
        const sheet = wb.Sheets[name];
        return sheet ? XLSX.utils.sheet_to_csv(sheet) : '';
      }).join('\n');
    } else {
      // .txt y .csv: texto plano
      text = file.buffer.toString('utf-8');
    }
  } else {
    throw new HttpError(400, 'Enviá texto o un archivo para importar');
  }

  if (text.trim().length === 0) {
    throw new HttpError(400, 'No se pudo extraer texto del archivo');
  }
  if (text.length > 50_000) {
    throw new HttpError(413, 'El documento es demasiado largo (máx 50 000 caracteres)');
  }
  return text;
}

// ─── POST /import/parse ───────────────────────────────────────────────────────
// Extrae texto, llama al LLM y devuelve el preview SIN guardar nada.

importRouter.post('/parse', upload.single('file'), async (req, res) => {
  const userId = getUserId(req);
  const pastedText = typeof req.body?.text === 'string' ? req.body.text : undefined;
  const text = await extractText(req.file, pastedText);
  const allowedGroups = [...(await getAllowedMuscleGroups(userId))];
  const preview = await extractRoutine(text, allowedGroups);
  ok(res, preview);
});

// ─── POST /import/commit ──────────────────────────────────────────────────────
// Recibe la rutina confirmada (JSON), la valida con Zod y la persiste en transacción.

importRouter.post('/commit', async (req, res) => {
  const userId = getUserId(req);
  const parsed = CommitRoutineSchema.safeParse(req.body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    // El mensaje de Zod solo dice el tipo esperado ("expected string, received null"), no en qué
    // campo: sin la ruta, un error de validación acá es indiagnosticable desde el celular.
    // days.0.exercises.2.name → "día 1, ejercicio 3, name".
    const ruta = (first?.path ?? [])
      .map((seg, i, all) => {
        if (typeof seg === 'number') return '';
        if (seg === 'days') return `día ${Number(all[i + 1] ?? 0) + 1}`;
        if (seg === 'exercises') return `ejercicio ${Number(all[i + 1] ?? 0) + 1}`;
        return String(seg);
      })
      .filter(Boolean)
      .join(', ');
    const detalle = first?.message ?? 'datos incorrectos';
    throw new HttpError(400, `Rutina inválida${ruta ? ` (${ruta})` : ''}: ${detalle}`);
  }
  const routine = parsed.data;

  // Re-validar muscleGroup server-side (defensa: el cliente pudo tocar el valor en el
  // preview); el conjunto permitido es built-in ∪ custom de ESTE usuario.
  const allowed = await getAllowedMuscleGroups(userId);
  function resolveMuscleGroup(raw: string | null): string | null {
    if (!raw) return null;
    const normalized = normalizeMg(raw);
    for (const candidate of allowed) {
      if (normalizeMg(candidate) === normalized) return candidate;
    }
    return null;
  }

  const created = await prisma.$transaction(async (tx) => {
    // 1) Resolver/crear ejercicios por nombre (case-insensitive, scopeado userId).
    // DECISIÓN: se traen TODOS los ejercicios del usuario de una sola query y el cruce se
    // hace en memoria, en vez de un findFirst por nombre. El camino anterior hacía ~2 idas y
    // vueltas POR EJERCICIO dentro de la transacción; con una rutina de 4 días × 8 ejercicios
    // eran más de 60 contra el pooler de Supabase y se comía el timeout de 5s de Prisma
    // (P2028: "Transaction not found"), o sea que ningún import de tamaño real cerraba.
    // Acá son 3 queries fijas, sin importar cuán grande sea la rutina.
    const propios = await tx.exercise.findMany({
      where: { userId },
      select: { id: true, name: true },
    });
    const nameToId = new Map<string, string>(propios.map((e) => [e.name.toLowerCase(), e.id]));

    // DECISIÓN: muscleGroup solo se setea al CREAR el ejercicio; si ya existía, no se
    // pisa su categorización previa.
    const faltantes = new Map<string, { name: string; muscleGroup: string | null }>();
    for (const day of routine.days) {
      for (const ex of day.exercises) {
        const key = ex.name.toLowerCase();
        if (nameToId.has(key) || faltantes.has(key)) continue;
        faltantes.set(key, { name: ex.name, muscleGroup: resolveMuscleGroup(ex.muscleGroup) });
      }
    }
    if (faltantes.size > 0) {
      const nuevos = [...faltantes.values()];
      await tx.exercise.createMany({ data: nuevos.map((n) => ({ ...n, userId })) });
      // Match exacto (sin 'insensitive') a propósito: son los nombres que acabamos de insertar
      // con esa misma capitalización, así que no hace falta el índice case-insensitive.
      const recienCreados = await tx.exercise.findMany({
        where: { userId, name: { in: nuevos.map((n) => n.name) } },
        select: { id: true, name: true },
      });
      for (const e of recienCreados) nameToId.set(e.name.toLowerCase(), e.id);
    }

    // 2) Crear la rutina al final del orden.
    const last = await tx.routine.findFirst({ where: { userId }, orderBy: { order: 'desc' } });
    const routineRow = await tx.routine.create({
      data: { name: routine.name, userId, order: (last?.order ?? -1) + 1 },
    });

    // 3) Días uno por uno (createMany no devuelve los ids y los necesitamos para los ítems)
    //    y TODOS los ítems en un solo createMany, por el mismo motivo que el paso 1.
    const items: Array<{
      routineDayId: string;
      exerciseId: string;
      order: number;
      plannedSets: number | null;
      plannedReps: string | null;
      plannedRir: string | null;
      restSeconds: number | null;
      note: string | null;
    }> = [];
    for (const [di, day] of routine.days.entries()) {
      const dayRow = await tx.routineDay.create({
        data: {
          name: day.name ?? `Día ${di + 1}`,
          routineId: routineRow.id,
          order: di,
        },
      });
      for (const [ei, ex] of day.exercises.entries()) {
        items.push({
          routineDayId: dayRow.id,
          exerciseId: nameToId.get(ex.name.toLowerCase())!,
          order: ei,
          plannedSets: ex.plannedSets,
          plannedReps: ex.plannedReps,
          plannedRir: ex.plannedRir,
          restSeconds: ex.restSeconds,
          note: ex.note,
        });
      }
    }
    if (items.length > 0) await tx.routineDayExercise.createMany({ data: items });

    // 4) Auto-guardar los descansos de la rutina como presets del cronómetro.
    // DECISIÓN: va DENTRO de la transacción y con skipDuplicates, no con un check previo.
    // El unique([userId, seconds]) es el que decide: los valores que ya existían se saltan
    // solos y los nuevos entran, sin carrera posible si se importan dos rutinas a la vez.
    // No cambia la respuesta del endpoint (sigue devolviendo la rutina) para no romper el
    // frontend: la pantalla del cronómetro recarga sus presets sola.
    const segundos = presetSecondsFromRoutine(
      routine.days.flatMap((d) => d.exercises.map((ex) => ex.restSeconds)),
    );
    if (segundos.length > 0) {
      await tx.timerPreset.createMany({
        data: segundos.map((seconds) => ({ userId, seconds, source: 'import' })),
        skipDuplicates: true,
      });
    }

    // 5) Devolver rutina completa (mismo shape que GET /routines).
    return tx.routine.findUniqueOrThrow({
      where: { id: routineRow.id },
      include: fullInclude,
    });
  },
  // El default de Prisma son 5s de transacción y 2s de espera por conexión. Con el paso 1 y
  // el 3 ya batcheados alcanzan de sobra, pero la base está en otro continente y el pooler
  // puede tardar: el margen extra evita que un pico de latencia tire un import ya validado.
  { timeout: 20_000, maxWait: 10_000 });

  ok(res, created, 201);
});
