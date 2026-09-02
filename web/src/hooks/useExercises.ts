import { useCallback, useEffect, useState } from 'react';
import type { Exercise } from '../types';
import {
  createExercise,
  deleteExercise,
  listExercises,
  updateExercise,
} from '../api/exercises';

type Status = 'loading' | 'error' | 'ready';

// Hook de datos de ejercicios: centraliza los 4 estados (cargando/error/vacío/datos) y el CRUD.
// 'vacío' no es un status aparte: es ready con la lista en []; la UI lo distingue.
export function useExercises() {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setStatus('loading');
    setError(null);
    try {
      const data = await listExercises();
      setExercises(data);
      setStatus('ready');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error desconocido');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const add = useCallback(async (input: { name: string; muscleGroup: string }) => {
    const created = await createExercise(input);
    setExercises((prev) => [created, ...prev]);
  }, []);

  const edit = useCallback(async (id: string, input: { name?: string; muscleGroup?: string }) => {
    const updated = await updateExercise(id, input);
    setExercises((prev) => prev.map((ex) => (ex.id === id ? updated : ex)));
  }, []);

  const remove = useCallback(async (id: string) => {
    await deleteExercise(id);
    setExercises((prev) => prev.filter((ex) => ex.id !== id));
  }, []);

  // Borrado múltiple: N DELETE /exercises/:id en paralelo, sin endpoint batch.
  // DECISIÓN: allSettled y no Promise.all. Con all, el primer rechazo abandona el resto y la
  // lista queda mintiendo sobre lo que realmente se borró; acá se saca de la lista SOLO lo que
  // el servidor confirmó y se devuelve qué falló para poder decirlo.
  const removeMany = useCallback(
    async (
      ids: string[],
    ): Promise<{ deleted: string[]; failed: Array<{ id: string; message: string }> }> => {
      const results = await Promise.allSettled(ids.map((id) => deleteExercise(id)));
      const deleted: string[] = [];
      // Se guarda el motivo, no solo el id: "no se pudieron borrar 2" sin la razón deja al
      // usuario sin saber si fue la sesión vencida, la red o el server.
      const failed: Array<{ id: string; message: string }> = [];
      results.forEach((r, i) => {
        if (r.status === 'fulfilled') deleted.push(ids[i]);
        else {
          failed.push({
            id: ids[i],
            message: r.reason instanceof Error ? r.reason.message : 'Error desconocido',
          });
        }
      });
      if (deleted.length > 0) {
        const gone = new Set(deleted);
        setExercises((prev) => prev.filter((ex) => !gone.has(ex.id)));
      }
      return { deleted, failed };
    },
    [],
  );

  return { exercises, status, error, reload: load, add, edit, remove, removeMany };
}
