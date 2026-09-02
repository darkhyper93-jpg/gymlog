// Etiqueta corta de una duración de descanso: 45s · 2min · 2:30.
// Vive suelta porque la usan la sección de cronómetro y el widget flotante, y tienen que
// mostrar exactamente lo mismo (redondear 90s a "2m" en uno de los dos sería mentir).
export function formatPreset(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const r = seconds % 60;
  return r === 0 ? `${m}min` : `${m}:${String(r).padStart(2, '0')}`;
}
