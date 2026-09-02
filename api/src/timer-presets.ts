import { Router } from 'express';
import { prisma } from './db';
import { getUserId } from './auth';
import { HttpError, ok } from './http';

export const timerPresetsRouter = Router();

// Topes de duración de un preset. 5s es lo mínimo con sentido para un descanso y 1h es un
// techo defensivo: el campo es un Int que viene del cliente.
const MIN_SECONDS = 5;
const MAX_SECONDS = 3600;

// De dónde salió el preset. 'import' se marca en la UI con un punto para que se entienda
// por qué apareció solo.
export type PresetSource = 'manual' | 'import';

function parseSeconds(body: unknown): number {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.seconds !== 'number' || !Number.isInteger(b.seconds)) {
    throw new HttpError(400, 'seconds es requerido y debe ser un entero');
  }
  if (b.seconds < MIN_SECONDS || b.seconds > MAX_SECONDS) {
    throw new HttpError(400, `seconds debe estar entre ${MIN_SECONDS} y ${MAX_SECONDS}`);
  }
  return b.seconds;
}

// Tope de presets que puede sumar UN import.
// DECISIÓN: el rango 5..3600 acota cada valor pero no cuántos entran. Con los topes del
// preview (14 días × 40 ejercicios) un solo /import/commit podría meter 560 presets distintos
// y dejar la grilla del cronómetro inservible, y el borrado es de a uno. Doce entra en tres
// filas de la grilla y cubre de sobra los descansos reales de cualquier rutina.
const MAX_PRESETS_POR_IMPORT = 12;

// Normaliza los segundos de una rutina importada a presets válidos: descarta null, 0 y
// cualquier cosa fuera de rango, deduplica dentro del mismo import y corta en el tope.
export function presetSecondsFromRoutine(values: Array<number | null | undefined>): number[] {
  const out = new Set<number>();
  for (const v of values) {
    if (typeof v !== 'number' || !Number.isInteger(v)) continue;
    if (v < MIN_SECONDS || v > MAX_SECONDS) continue;
    out.add(v);
  }
  // Se ordena ANTES de cortar: si hay que descartar, que sobrevivan los descansos cortos, que
  // son los que se usan de verdad entre series.
  return [...out].sort((a, b) => a - b).slice(0, MAX_PRESETS_POR_IMPORT);
}

// GET /timer-presets — los presets del usuario, del más corto al más largo.
timerPresetsRouter.get('/', async (req, res) => {
  const userId = getUserId(req);
  const presets = await prisma.timerPreset.findMany({
    where: { userId },
    orderBy: { seconds: 'asc' },
  });
  ok(res, presets);
});

// POST /timer-presets — crea { seconds }.
// DECISIÓN: es IDEMPOTENTE. Si ya existe un preset con ese valor devuelve el que ya estaba
// (200) en vez de un 409, así el cliente nunca tiene que preguntar antes si existe.
// El findUnique es solo para distinguir 200 de 201: el alta va por upsert y NO por create
// porque entre las dos queries hay una ventana real (doble tap en "Guardar" desde el celu
// manda dos POST). Con create, el segundo choca contra el unique y sale un 500 genérico;
// con upsert devuelve el que quedó, que es justo lo que el endpoint promete.
timerPresetsRouter.post('/', async (req, res) => {
  const userId = getUserId(req);
  const seconds = parseSeconds(req.body);

  const existing = await prisma.timerPreset.findUnique({
    where: { userId_seconds: { userId, seconds } },
  });
  if (existing) {
    ok(res, existing);
    return;
  }

  const created = await prisma.timerPreset.upsert({
    where: { userId_seconds: { userId, seconds } },
    update: {},
    create: { userId, seconds, source: 'manual' satisfies PresetSource },
  });
  ok(res, created, 201);
});

// DELETE /timer-presets/:id — borra un preset PROPIO. El filtro por userId es lo que evita
// que alguien borre el preset de otro pasando un id ajeno (devuelve 404, no filtra que existe).
timerPresetsRouter.delete('/:id', async (req, res) => {
  const userId = getUserId(req);
  const { id } = req.params;

  const deleted = await prisma.timerPreset.deleteMany({ where: { id, userId } });
  if (deleted.count === 0) throw new HttpError(404, 'Preset no encontrado');

  ok(res, { id });
});
