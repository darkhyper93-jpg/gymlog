import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restToSeconds, PreviewRoutineSchema, CommitRoutineSchema } from './lib/llm.js';

// ─── restToSeconds: el texto crudo de descanso que devuelve el LLM ────────────

test('restToSeconds — minutos en sus varias formas', () => {
  assert.equal(restToSeconds('2 min'), 120);
  assert.equal(restToSeconds('2 minutos'), 120);
  assert.equal(restToSeconds("1'"), 60);
  assert.equal(restToSeconds('1.5 min'), 90);
});

test('restToSeconds — segundos y formato m:ss', () => {
  assert.equal(restToSeconds('90s'), 90);
  assert.equal(restToSeconds('45 seg'), 45);
  assert.equal(restToSeconds('1:30'), 90);
  assert.equal(restToSeconds('2:05'), 125);
});

test('restToSeconds — número pelado se interpreta como segundos', () => {
  assert.equal(restToSeconds('90'), 90);
});

test('restToSeconds — ausente o ilegible devuelve null', () => {
  assert.equal(restToSeconds(null), null);
  assert.equal(restToSeconds(undefined), null);
  assert.equal(restToSeconds(''), null);
  assert.equal(restToSeconds('   '), null);
  assert.equal(restToSeconds('lo que quieras'), null);
});

// ─── Defaults del schema ──────────────────────────────────────────────────────
// El prompt le pide al LLM que OMITA las claves que no encuentra en vez de mandarlas en null
// (baja ~40% los tokens de salida). Eso solo es seguro porque cada campo opcional tiene
// .default(null): si estos defaults se rompen, el import se cae con documentos incompletos.

test('preview — un ejercicio con solo el nombre completa el resto en null', () => {
  const parsed = PreviewRoutineSchema.parse({
    days: [{ exercises: [{ name: 'Press banca' }] }],
  });
  assert.equal(parsed.name, null);
  assert.equal(parsed.days[0]!.name, null);
  const ex = parsed.days[0]!.exercises[0]!;
  assert.equal(ex.name, 'Press banca');
  assert.equal(ex.plannedSets, null);
  assert.equal(ex.plannedReps, null);
  assert.equal(ex.plannedRir, null);
  assert.equal(ex.restSeconds, null);
  assert.equal(ex.note, null);
  assert.equal(ex.muscleGroup, null);
});

test('preview — un ejercicio sin ninguna clave deja name en null ("no encontrado")', () => {
  const parsed = PreviewRoutineSchema.parse({ days: [{ exercises: [{}] }] });
  assert.equal(parsed.days[0]!.exercises[0]!.name, null);
});

test('preview — un día sin ejercicios es válido (array vacío)', () => {
  const parsed = PreviewRoutineSchema.parse({ days: [{ exercises: [] }] });
  assert.equal(parsed.days[0]!.exercises.length, 0);
});

test('preview — sin la clave "days" el parseo falla (es obligatoria)', () => {
  assert.equal(PreviewRoutineSchema.safeParse({ name: 'Rutina' }).success, false);
  assert.equal(PreviewRoutineSchema.safeParse({ days: [] }).success, false);
});

test('commit — el nombre del ejercicio sí es obligatorio y no puede ir vacío', () => {
  assert.equal(CommitRoutineSchema.safeParse({ days: [{ exercises: [{}] }] }).success, false);
  assert.equal(
    CommitRoutineSchema.safeParse({ days: [{ exercises: [{ name: '  ' }] }] }).success,
    false,
  );
  const okParse = CommitRoutineSchema.safeParse({ days: [{ exercises: [{ name: 'Remo' }] }] });
  assert.equal(okParse.success, true);
});

// El frontend manda name: null cuando el usuario deja vacio el titulo (cleanForCommit hace
// nullIfEmpty('')), y una rutina pegada en texto plano casi nunca trae titulo. .default() en Zod
// solo dispara con undefined, asi que ese null tiene que caer igual en el default.
test('commit — sin nombre de rutina cae en el default "Rutina importada"', () => {
  const casos: Array<[string, unknown]> = [
    ['omitida',      { days: [{ exercises: [{ name: 'Remo' }] }] }],
    ['null',         { name: null, days: [{ exercises: [{ name: 'Remo' }] }] }],
    ['vacia',        { name: '', days: [{ exercises: [{ name: 'Remo' }] }] }],
    ['solo espacios',{ name: '   ', days: [{ exercises: [{ name: 'Remo' }] }] }],
  ];
  for (const [label, body] of casos) {
    const r = CommitRoutineSchema.safeParse(body);
    assert.equal(r.success, true, `name ${label} deberia parsear`);
    if (r.success) assert.equal(r.data.name, 'Rutina importada', `name ${label}`);
  }
});

test('commit — un titulo de rutina real se conserva y se trimea', () => {
  const r = CommitRoutineSchema.parse({ name: '  Full body  ', days: [{ exercises: [{ name: 'Remo' }] }] });
  assert.equal(r.name, 'Full body');
});

test('commit — un titulo que no es string sigue siendo invalido', () => {
  assert.equal(CommitRoutineSchema.safeParse({ name: 42, days: [{ exercises: [{ name: 'Remo' }] }] }).success, false);
});

test('commit — se respetan los topes de 14 días y 40 ejercicios por día', () => {
  const dia = { exercises: [{ name: 'Remo' }] };
  assert.equal(CommitRoutineSchema.safeParse({ days: Array(15).fill(dia) }).success, false);
  const exceso = { exercises: Array(41).fill({ name: 'Remo' }) };
  assert.equal(CommitRoutineSchema.safeParse({ days: [exceso] }).success, false);
});
