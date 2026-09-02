import { test } from 'node:test';
import assert from 'node:assert/strict';
import { presetSecondsFromRoutine } from './timer-presets.js';

// presetSecondsFromRoutine es lo que decide qué descansos de una rutina importada terminan
// siendo presets del cronómetro. Es la única parte del auto-guardado que puede filtrar basura
// (la unicidad contra lo que YA existe la resuelve el unique de la base, no este helper).

test('presetSecondsFromRoutine — descarta null y undefined', () => {
  assert.deepEqual(presetSecondsFromRoutine([null, undefined, 90]), [90]);
  assert.deepEqual(presetSecondsFromRoutine([null, null]), []);
});

test('presetSecondsFromRoutine — descarta lo que no es entero', () => {
  assert.deepEqual(presetSecondsFromRoutine([90.5, NaN, Infinity, 60]), [60]);
});

test('presetSecondsFromRoutine — descarta fuera de rango, conserva los bordes', () => {
  assert.deepEqual(presetSecondsFromRoutine([0, 4, 5, 3600, 3601, -60]), [5, 3600]);
});

test('presetSecondsFromRoutine — deduplica dentro del mismo import', () => {
  assert.deepEqual(presetSecondsFromRoutine([90, 90, 90, 120, 120]), [90, 120]);
});

test('presetSecondsFromRoutine — devuelve ordenado de menor a mayor', () => {
  assert.deepEqual(presetSecondsFromRoutine([180, 45, 120, 60]), [45, 60, 120, 180]);
});

test('presetSecondsFromRoutine — corta en 12 y deja los descansos más cortos', () => {
  // 20 valores distintos y válidos: un commit armado a mano podría mandar cientos.
  const muchos = Array.from({ length: 20 }, (_, i) => 10 + i * 10);
  const out = presetSecondsFromRoutine(muchos);
  assert.equal(out.length, 12);
  assert.deepEqual(out, [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120]);
});

test('presetSecondsFromRoutine — 12 exactos pasan enteros', () => {
  const doce = Array.from({ length: 12 }, (_, i) => 10 + i * 10);
  assert.deepEqual(presetSecondsFromRoutine(doce), doce);
});

test('presetSecondsFromRoutine — una rutina sin ningún descanso no genera presets', () => {
  assert.deepEqual(presetSecondsFromRoutine([]), []);
  assert.deepEqual(presetSecondsFromRoutine([null, null, null]), []);
});
