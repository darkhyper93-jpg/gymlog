// Preferencias del cronómetro que viven en localStorage.
// DECISIÓN: estas SÍ son por dispositivo (a diferencia de los presets, que van por API):
// dependen de cómo usás la app en ese aparato concreto, no de quién sos.

const AUTO_START_KEY = 'rest-timer-autostart';
const REST_BETWEEN_KEY = 'rest-between-exercises';

const REST_BETWEEN_DEFAULT = 180;

// Default ON: arrancar solo al cargar la serie es lo único que funciona sin tocar la pantalla
// justo cuando estás entre serie y serie con una mano. Apagarlo es una decisión explícita.
export function loadAutoStart(): boolean {
  try {
    return localStorage.getItem(AUTO_START_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function saveAutoStart(enabled: boolean) {
  try {
    localStorage.setItem(AUTO_START_KEY, enabled ? 'on' : 'off');
  } catch { /* noop */ }
}

// Descanso al marcar "última serie de este ejercicio". 0 = no arrancar nada.
export function loadRestBetweenExercises(): number {
  try {
    const raw = localStorage.getItem(REST_BETWEEN_KEY);
    if (raw !== null) {
      const n = Number(raw);
      if (Number.isInteger(n) && n >= 0) return n;
    }
  } catch { /* noop */ }
  return REST_BETWEEN_DEFAULT;
}

export function saveRestBetweenExercises(seconds: number) {
  try {
    localStorage.setItem(REST_BETWEEN_KEY, String(seconds));
  } catch { /* noop */ }
}
