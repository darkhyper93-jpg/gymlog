import { apiRequest } from './client';
import type { TimerPreset } from '../types';

// Presets de duración del cronómetro. Van por API (y no en localStorage) para que se vean
// iguales desde el celular, la web y el escritorio.

export function listTimerPresets(): Promise<TimerPreset[]> {
  return apiRequest<TimerPreset[]>('/timer-presets');
}

// El backend es idempotente: si ya existe un preset con esos segundos devuelve el existente
// (200) en vez de fallar, así que el cliente no tiene que chequear antes.
export function createTimerPreset(seconds: number): Promise<TimerPreset> {
  return apiRequest<TimerPreset>('/timer-presets', { method: 'POST', body: { seconds } });
}

export function deleteTimerPreset(id: string): Promise<{ id: string }> {
  return apiRequest<{ id: string }>(`/timer-presets/${id}`, { method: 'DELETE' });
}
