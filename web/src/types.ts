// Tipos que cruzan la frontera con la API. Reflejan el modelo del backend (schema.prisma).

export type Exercise = {
  id: string;
  name: string;
  target: string | null;
  muscleGroup: string | null; // clave de grupo muscular; null en ejercicios viejos
  restSeconds: number | null; // segundos de descanso objetivo para el timer; null = sin preferencia
  createdAt: string; // ISO date string
  // Cantidad de series registradas. Opcional a propósito: SOLO viene en GET /exercises, que es
  // donde el borrado múltiple lo necesita para avisar qué se lleva la cascada. Los Exercise
  // embebidos en una rutina no lo traen (sería un subquery por ítem sin nadie que lo use).
  setsCount?: number;
};

export type WorkoutSet = {
  id: string;
  exerciseId: string;
  date: string; // ISO date string
  weight: number;
  reps: number;
  rir: number | null;
  note: string | null;
  order: number;
  createdAt: string;
};

// Respuesta de GET /exercises/:id/last — null si nunca se registró nada.
export type LastSession = {
  date: string;
  sets: WorkoutSet[];
} | null;

// ─── Rutinas ─────────────────────────────────────────────────────────────────

export type RoutineDayExercise = {
  id: string;
  routineDayId: string;
  exerciseId: string;
  order: number;
  exercise: Exercise; // Exercise embebido (include del backend)
  // Campos del plan importado (B2). Todos opcionales: null si no se importó valor.
  plannedSets: number | null;
  plannedReps: string | null;
  plannedRir: string | null;
  restSeconds: number | null;
  note: string | null;
};

export type RoutineDay = {
  id: string;
  routineId: string;
  name: string;
  order: number;
  exercises: RoutineDayExercise[];
};

export type Routine = {
  id: string;
  name: string;
  userId: string;
  order: number;
  createdAt: string;
  days: RoutineDay[];
  // Sugerencias de carga/deload (solo lectura) para esta rutina. Default false.
  autoDeloadEnabled: boolean;
};

// ─── Autorregulación (sugerencias de solo lectura) ────────────────────────────

export type LoadSuggestion = {
  action: 'subir' | 'mantener' | 'bajar' | 'sin-datos';
  suggestedWeight?: number;
  rationale: string;
  confidence: 'alta' | 'media' | 'baja';
  rirUsed: boolean;
};

export type RoutineDeloadStatus = {
  deloadSuggested: boolean;
  rationale: string;
  eligibleExercises: number;
  stalledExercises: number;
  deloadPctMin?: number;
  deloadPctMax?: number;
};

// ─── Importar rutinas ─────────────────────────────────────────────────────────

export type ImportExercise = {
  name: string | null; // null = "no encontrado" en el preview
  plannedSets: number | null;
  plannedReps: string | null;
  plannedRir: string | null;
  restSeconds: number | null;
  note: string | null;
  muscleGroup: string | null; // grupo inferido por la IA; editable en el preview
};
export type ImportDay = { name: string | null; exercises: ImportExercise[] };
export type ImportRoutine = { name: string | null; days: ImportDay[] };

// ─── Cronómetro ───────────────────────────────────────────────────────────────

// Preset de duración del cronómetro. Vive en la base (no en localStorage) porque tiene que
// verse igual desde el celular, la web y el escritorio.
export type TimerPreset = {
  id: string;
  userId: string;
  seconds: number;
  source: 'manual' | 'import'; // 'import' = entró solo desde una rutina importada
  createdAt: string;
};

// ─── Grupos musculares personalizados ─────────────────────────────────────────

export type MuscleGroup = { id: string; name: string; createdAt: string };

// ─── Peso corporal ────────────────────────────────────────────────────────────

export type BodyWeightEntry = {
  id: string;
  userId: string;
  date: string;
  weight: number;
  createdAt: string;
};

// ─── Logros ───────────────────────────────────────────────────────────────────

export type Achievement = {
  key: string;
  title: string;
  description: string;
  icon: string; // nombre del icono (mapeado a SVG en el frontend)
  unlocked: boolean;
  unlockedAt: string | null; // ISO date string
};
