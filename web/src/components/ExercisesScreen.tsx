import { useMemo, useState } from 'react';
import type { Exercise, MuscleGroup } from '../types';
import { useExercises } from '../hooks/useExercises';
import { useMuscleGroups } from '../hooks/useMuscleGroups';
import { MUSCLE_GROUPS } from '../muscleGroups';
import { Button, Card, IconButton, Modal, Spinner, StateView } from './ui';
import { ExerciseForm } from './ExerciseForm';
import {
  AlertTriangleIcon,
  CheckIcon,
  CheckSquareIcon,
  DumbbellIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
  XIcon,
} from './icons';

const OTHERS_KEY = '__otros__';

type Section = { key: string; label: string; items: Exercise[] };

// Agrupa los ejercicios por grupo muscular, respetando el orden de MUSCLE_GROUPS, después los
// custom (orden de creación) y dejando "Otros" al final para los sin grupo.
function groupExercises(exercises: Exercise[], customGroups: MuscleGroup[]): Section[] {
  const byKey = new Map<string, Exercise[]>();
  for (const ex of exercises) {
    const key = ex.muscleGroup ?? OTHERS_KEY;
    const bucket = byKey.get(key);
    if (bucket) bucket.push(ex);
    else byKey.set(key, [ex]);
  }
  const sections: Section[] = [];
  for (const g of MUSCLE_GROUPS) {
    const items = byKey.get(g.key);
    if (items && items.length > 0) sections.push({ key: g.key, label: g.label, items });
  }
  for (const g of customGroups) {
    const items = byKey.get(g.name);
    if (items && items.length > 0) sections.push({ key: g.name, label: g.name, items });
  }
  const others = byKey.get(OTHERS_KEY);
  if (others && others.length > 0) sections.push({ key: OTHERS_KEY, label: 'Otros', items: others });
  return sections;
}

function setsLabel(count: number | undefined): string | null {
  if (count === undefined) return null;
  if (count === 0) return 'sin series';
  return count === 1 ? '1 serie' : `${count} series`;
}

export function ExercisesScreen({ onSelect }: { onSelect: (exercise: Exercise) => void }) {
  const { exercises, status, error, reload, add, edit, remove, removeMany } = useExercises();
  const { groups: customGroups, add: addGroup, remove: removeGroup } = useMuscleGroups();
  const [adding, setAdding] = useState(false);

  // ─── Modo selección (borrado múltiple) ──────────────────────────────────────
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);

  const sections = useMemo(() => groupExercises(exercises, customGroups), [exercises, customGroups]);
  const selectedList = useMemo(
    () => exercises.filter((ex) => selected.has(ex.id)),
    [exercises, selected],
  );

  function exitSelection() {
    setSelecting(false);
    setSelected(new Set());
    setConfirming(false);
    setBulkError(null);
  }

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allSelected = exercises.length > 0 && selected.size === exercises.length;

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(exercises.map((ex) => ex.id)));
  }

  async function handleDeleteSelected() {
    setDeleting(true);
    setBulkError(null);
    const { failed } = await removeMany([...selected]);
    setDeleting(false);
    setConfirming(false);
    if (failed.length === 0) {
      exitSelection();
      return;
    }
    // Los que sí se borraron ya salieron de la lista; quedan seleccionados solo los que
    // fallaron, para poder reintentar sin volver a buscarlos uno por uno.
    setSelected(new Set(failed.map((f) => f.id)));
    const cuantos =
      failed.length === 1 ? 'No se pudo borrar 1 ejercicio' : `No se pudieron borrar ${failed.length} ejercicios`;
    setBulkError(`${cuantos} (${failed[0].message}). Quedaron seleccionados para reintentar.`);
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Barra de acciones: en modo selección la reemplaza la barra de selección.
          top-header = el alto del header fijo (token --spacing-header en index.css), para que
          "Borrar N" siga alcanzable con el pulgar después de scrollear una lista larga. */}
      {selecting ? (
        <div
          className="sticky top-header z-10 -mx-4 flex items-center gap-2.5 border-b border-border
            bg-surface px-4 py-2.5"
        >
          <IconButton aria-label="Salir del modo selección" onClick={exitSelection}>
            <XIcon className="h-5 w-5" />
          </IconButton>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-fg">
              {selected.size === 0
                ? 'Ninguno seleccionado'
                : selected.size === 1
                  ? '1 seleccionado'
                  : `${selected.size} seleccionados`}
            </p>
            <button
              type="button"
              onClick={toggleAll}
              className="text-[13px] font-semibold text-brand transition-colors hover:text-brand-strong"
            >
              {allSelected ? 'Deseleccionar todos' : 'Seleccionar todos'}
            </button>
          </div>
          <Button
            variant="danger"
            disabled={selected.size === 0 || deleting}
            onClick={() => setConfirming(true)}
            className="shrink-0 border border-danger/45 bg-danger/10 px-4"
          >
            <TrashIcon className="h-[18px] w-[18px]" />
            Borrar{selected.size > 0 ? ` ${selected.size}` : ''}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3 md:flex-row md:justify-end">
          {status === 'ready' && exercises.length > 0 && (
            <Button variant="secondary" onClick={() => setSelecting(true)} className="w-full md:w-auto">
              <CheckSquareIcon className="h-5 w-5" />
              Seleccionar
            </Button>
          )}
          <Button onClick={() => setAdding(true)} className="w-full md:w-auto">
            <PlusIcon className="h-5 w-5" />
            Agregar ejercicio
          </Button>
        </div>
      )}

      {bulkError && <p className="text-sm text-danger">{bulkError}</p>}

      {adding && (
        <Modal title="Agregar ejercicio" onClose={() => setAdding(false)}>
          <ExerciseForm
            submitLabel="Guardar"
            customGroups={customGroups}
            onCreateGroup={addGroup}
            onDeleteGroup={removeGroup}
            onSubmit={async (input) => {
              await add(input);
              setAdding(false);
            }}
            onCancel={() => setAdding(false)}
          />
        </Modal>
      )}

      {confirming && (
        <ConfirmDeleteManyModal
          exercises={selectedList}
          deleting={deleting}
          onCancel={() => setConfirming(false)}
          onConfirm={() => void handleDeleteSelected()}
        />
      )}

      {status === 'loading' && <Spinner />}

      {status === 'error' && (
        <StateView
          icon={<AlertTriangleIcon className="h-10 w-10 text-danger" />}
          title="No se pudieron cargar los ejercicios"
          subtitle={error ?? undefined}
          action={
            <Button variant="ghost" onClick={() => void reload()}>
              Reintentar
            </Button>
          }
        />
      )}

      {status === 'ready' && exercises.length === 0 && (
        <StateView
          icon={<DumbbellIcon className="h-10 w-10" />}
          title="Todavía no hay ejercicios"
          subtitle="Agregá tu primer ejercicio para empezar a registrar tus series."
          action={
            <Button onClick={() => setAdding(true)}>
              <PlusIcon className="h-5 w-5" />
              Agregar ejercicio
            </Button>
          }
        />
      )}

      {status === 'ready' && exercises.length > 0 && (
        // 1 columna en celular (mobile-first); hasta 3 columnas en pantalla ancha (masonry-ish).
        <div className="grid grid-cols-1 items-start gap-x-5 gap-y-7 md:grid-cols-2 lg:grid-cols-3">
          {sections.map((section) => (
            <section key={section.key} className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">
                  {section.label}
                </h2>
                <span className="rounded bg-surface-2 px-2 py-0.5 text-xs text-muted">
                  {section.items.length}
                </span>
              </div>
              <ul className="flex flex-col gap-4">
                {section.items.map((ex) => (
                  <li key={ex.id}>
                    {selecting ? (
                      <SelectableExerciseCard
                        exercise={ex}
                        checked={selected.has(ex.id)}
                        onToggle={() => toggleOne(ex.id)}
                      />
                    ) : (
                      <ExerciseCard
                        exercise={ex}
                        customGroups={customGroups}
                        onCreateGroup={addGroup}
                        onDeleteGroup={removeGroup}
                        onEdit={edit}
                        onDelete={remove}
                        onSelect={onSelect}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

// Tarjeta en modo selección: TODA la tarjeta es el target táctil (no solo el checkbox), que es
// lo único que funciona bien eligiendo varios con el pulgar.
function SelectableExerciseCard({
  exercise,
  checked,
  onToggle,
}: {
  exercise: Exercise;
  checked: boolean;
  onToggle: () => void;
}) {
  const sets = setsLabel(exercise.setsCount);
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={onToggle}
      className={`w-full cursor-pointer rounded-xl border p-5 text-left shadow-card
        transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand
        focus-visible:ring-offset-2 focus-visible:ring-offset-bg
        ${checked ? 'border-brand bg-brand-soft' : 'border-border bg-surface hover:border-brand'}`}
    >
      <div className="flex items-center gap-3.5">
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border
            transition-colors ${checked ? 'border-brand bg-brand text-white' : 'border-border'}`}
        >
          {checked && <CheckIcon className="h-3.5 w-3.5" strokeWidth={3.2} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-bold text-fg">{exercise.name}</p>
          {sets && <p className="mt-0.5 text-[13px] text-muted">{sets}</p>}
        </div>
      </div>
    </button>
  );
}

// Confirmación del borrado múltiple.
// DECISIÓN: no es el confirm() nativo. La consecuencia real de borrar un ejercicio son las
// SERIES que se lleva puestas en cascada, y el diálogo del navegador no puede mostrar ese
// desglose; sin él la confirmación esconde justo lo único irreversible.
function ConfirmDeleteManyModal({
  exercises,
  deleting,
  onCancel,
  onConfirm,
}: {
  exercises: Exercise[];
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  // Si algún ejercicio vino SIN setsCount (backend viejo todavía desplegado), el ?? 0 haría
  // que el total diera 0 y el banner desapareciera justo cuando más falta hace: la advertencia
  // de cascada es la razón de existir de este modal. En ese caso se avisa sin el número.
  const cuentaDesconocida = exercises.some((ex) => ex.setsCount === undefined);
  const totalSets = exercises.reduce((acc, ex) => acc + (ex.setsCount ?? 0), 0);
  const title =
    exercises.length === 1 ? 'Borrar 1 ejercicio' : `Borrar ${exercises.length} ejercicios`;

  return (
    <Modal title={title} onClose={onCancel}>
      <div className="flex flex-col gap-4.5">
        {(cuentaDesconocida || totalSets > 0) && (
          <div className="flex gap-3 rounded-xl border border-danger/35 bg-danger/10 p-3.5">
            <AlertTriangleIcon className="mt-px h-5 w-5 shrink-0 text-danger" />
            <p className="text-[13px] leading-relaxed text-fg">
              {cuentaDesconocida ? (
                <>
                  Se borran también <strong className="font-bold">todas las series</strong>{' '}
                  registradas de estos ejercicios. No se puede deshacer.
                </>
              ) : (
                <>
                  Se borran también{' '}
                  <strong className="font-bold">
                    {totalSets === 1 ? '1 serie' : `${totalSets} series`}
                  </strong>{' '}
                  registradas. No se puede deshacer.
                </>
              )}
            </p>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Se van a borrar
          </p>
          <ul className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
            {exercises.map((ex) => (
              <li
                key={ex.id}
                className="flex items-center justify-between gap-3 rounded-lg bg-surface-lowest
                  px-3.5 py-2.5"
              >
                <span className="min-w-0 truncate text-[15px] font-semibold text-fg">{ex.name}</span>
                <span className="shrink-0 text-[13px] text-muted">
                  {setsLabel(ex.setsCount) ?? ''}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex gap-2.5">
          <Button variant="secondary" onClick={onCancel} disabled={deleting} className="flex-1">
            Cancelar
          </Button>
          <Button
            variant="danger"
            onClick={onConfirm}
            disabled={deleting}
            className="flex-1 border border-danger/45 bg-danger/10"
          >
            {deleting ? 'Borrando…' : `Borrar ${exercises.length}`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function ExerciseCard({
  exercise,
  customGroups,
  onCreateGroup,
  onDeleteGroup,
  onEdit,
  onDelete,
  onSelect,
}: {
  exercise: Exercise;
  customGroups: MuscleGroup[];
  onCreateGroup: (name: string) => Promise<MuscleGroup>;
  onDeleteGroup: (id: string) => Promise<void>;
  onEdit: (id: string, input: { name?: string; muscleGroup?: string }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSelect: (exercise: Exercise) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setDeleting(true);
    setError(null);
    try {
      await onDelete(exercise.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo borrar');
      setDeleting(false);
      setConfirming(false);
    }
  }

  return (
    <>
      <Card className="flex flex-col gap-4 transition-colors hover:border-brand">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-2">
            <p className="truncate text-lg font-bold text-fg">{exercise.name}</p>
          </div>
          <div className="flex shrink-0 gap-1">
            <IconButton aria-label="Editar ejercicio" onClick={() => setEditing(true)}>
              <PencilIcon className="h-5 w-5" />
            </IconButton>
            <IconButton
              aria-label="Borrar ejercicio"
              onClick={() => setConfirming(true)}
              disabled={deleting}
              className="hover:bg-danger/10 hover:text-danger"
            >
              <TrashIcon className="h-5 w-5" />
            </IconButton>
          </div>
        </div>
        <Button variant="secondary" onClick={() => onSelect(exercise)} className="w-full">
          Registrar hoy
        </Button>
        {error && <p className="text-sm text-danger">{error}</p>}
      </Card>

      {/* El borrado de a uno usa el MISMO modal que el múltiple: si el desglose de series hace
          falta para borrar tres, hace igual de falta para borrar uno. */}
      {confirming && (
        <ConfirmDeleteManyModal
          exercises={[exercise]}
          deleting={deleting}
          onCancel={() => setConfirming(false)}
          onConfirm={() => void handleDelete()}
        />
      )}

      {editing && (
        <Modal title="Editar ejercicio" onClose={() => setEditing(false)}>
          <ExerciseForm
            initial={{
              name: exercise.name,
              muscleGroup: exercise.muscleGroup ?? '',
            }}
            submitLabel="Guardar"
            customGroups={customGroups}
            onCreateGroup={onCreateGroup}
            onDeleteGroup={onDeleteGroup}
            onSubmit={async (input) => {
              await onEdit(exercise.id, input);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        </Modal>
      )}
    </>
  );
}
