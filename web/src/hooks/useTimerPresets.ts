import { useCallback, useEffect, useRef, useState } from 'react';
import type { TimerPreset } from '../types';
import { createTimerPreset, deleteTimerPreset, listTimerPresets } from '../api/timerPresets';

type Status = 'loading' | 'error' | 'ready';

// Hook de datos de los presets del cronómetro: los 4 estados (cargando/error/vacío/datos)
// más alta y baja. 'vacío' no es un status aparte: es ready con la lista en [].
// `enabled` evita el GET inútil mientras no hay sesión: App monta este hook antes de decidir
// si muestra el login, y sin el flag pegaría un 401 en cada visita a la pantalla de login.
export function useTimerPresets(enabled = true) {
  const [presets, setPresets] = useState<TimerPreset[]>([]);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);

  // Si ya cargamos alguna vez, revalidar NO vuelve a 'loading': la sección de cronómetro
  // recarga sus presets cada vez que se abre, y sin esto la grilla ya cargada desaparecía
  // detrás de un spinner por un instante en cada apertura.
  const yaCargo = useRef(false);

  const load = useCallback(async () => {
    if (!yaCargo.current) setStatus('loading');
    setError(null);
    try {
      const data = await listTimerPresets();
      setPresets(data);
      setStatus('ready');
      yaCargo.current = true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error desconocido');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    // Al cerrar sesión se vacía la lista: si en el mismo navegador entra otro usuario, sin
    // esto vería los presets del anterior hasta que resuelva el GET.
    if (!enabled) {
      setPresets([]);
      // Se resetea también el flag: el próximo usuario que entre tiene que ver su estado de
      // carga de verdad, no la lista vacía del anterior haciéndose pasar por "ya cargado".
      yaCargo.current = false;
      setStatus('loading');
      return;
    }
    void load();
  }, [enabled, load]);

  // Reordena por duración en el cliente para no depender de un reload: el backend devuelve
  // la lista ordenada, y un alta nueva tiene que caer en su lugar, no al final.
  const add = useCallback(async (seconds: number): Promise<TimerPreset> => {
    const created = await createTimerPreset(seconds);
    setPresets((prev) =>
      prev.some((p) => p.id === created.id)
        ? prev
        : [...prev, created].sort((a, b) => a.seconds - b.seconds),
    );
    return created;
  }, []);

  const remove = useCallback(async (id: string) => {
    await deleteTimerPreset(id);
    setPresets((prev) => prev.filter((p) => p.id !== id));
  }, []);

  return { presets, status, error, reload: load, add, remove };
}
