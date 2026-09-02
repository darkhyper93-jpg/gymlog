import { useEffect, useState } from 'react';
import type { TimerPreset } from '../types';
import { useRestTimerActions, useRestTimerState } from '../timer/restTimerContexts';
import {
  loadAutoStart,
  loadRestBetweenExercises,
  saveAutoStart,
  saveRestBetweenExercises,
} from '../timer/timerSettings';
import { formatPreset } from '../timer/format';
import { Button, Modal, Spinner, StateView, Toggle } from './ui';
import { AlertTriangleIcon, PauseIcon, PlayIcon, RotateCcwIcon, TimerIcon, XIcon } from './icons';

// Sección de cronómetro: el único lugar donde se maneja el descanso. Absorbe los presets, el
// ajuste "entre ejercicios" (que antes vivía suelto en Macros) y el interruptor del arranque
// automático. Se abre con el icono del header, desde cualquier pantalla.

// Espejo de los topes de api/src/timer-presets.ts, que es la fuente de verdad: acá solo
// evitan el viaje al servidor para mostrar el error antes. Si allá cambian, cambiar acá.
const MIN_SECONDS = 5;
const MAX_SECONDS = 3600;

// Duración que muestra el reloj cuando no hay cuenta corriendo ni ningún preset guardado.
const FALLBACK_SECONDS = 90;

function clockOf(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

const RING_R = 62;
const CIRCUMFERENCE = 2 * Math.PI * RING_R;

function Ring({ progress, done }: { progress: number; done: boolean }) {
  return (
    <svg viewBox="0 0 148 148" className="h-full w-full -rotate-90" aria-hidden="true">
      <circle cx="74" cy="74" r={RING_R} fill="none" strokeWidth="9" className="stroke-border" />
      <circle
        cx="74"
        cy="74"
        r={RING_R}
        fill="none"
        strokeWidth="9"
        strokeLinecap="round"
        className={`transition-all duration-500 ${done ? 'stroke-success' : 'stroke-brand'}`}
        strokeDasharray={CIRCUMFERENCE}
        strokeDashoffset={CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, progress)))}
      />
    </svg>
  );
}

export function TimerModal({
  presets,
  status,
  error,
  reload,
  addPreset,
  removePreset,
  onClose,
}: {
  presets: TimerPreset[];
  status: 'loading' | 'error' | 'ready';
  error: string | null;
  reload: () => Promise<void>;
  addPreset: (seconds: number) => Promise<TimerPreset>;
  removePreset: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const { remaining, total, running, active } = useRestTimerState();
  const { pause, resume, adjust, preset, close } = useRestTimerActions();

  // Duración elegida mientras NO hay cuenta corriendo: es lo que arranca el botón grande.
  const [picked, setPicked] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [newValue, setNewValue] = useState('');
  const [editing, setEditing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [autoStart, setAutoStart] = useState(loadAutoStart);
  const [restBetween, setRestBetween] = useState(() => String(loadRestBetweenExercises()));

  // Al abrir se recargan los presets: un import hecho después de montar la app pudo sumar
  // valores nuevos, y esta pantalla es la que tiene que mostrarlos al día.
  useEffect(() => {
    void reload();
  }, [reload]);

  const done = active && remaining === 0;
  const shown = active ? remaining : (picked ?? presets[0]?.seconds ?? FALLBACK_SECONDS);
  const progress = active ? (total > 0 ? remaining / total : 0) : 1;

  function handleMain() {
    if (!active) {
      preset(shown);
      return;
    }
    if (done) {
      preset(total);
      return;
    }
    if (running) pause();
    else resume();
  }

  // −15/+15 sirven en los dos modos: con cuenta corriendo mueven el reloj, y sin cuenta
  // afinan la duración que va a arrancar (que es cuando más falta hace ajustar a ojo).
  function handleAdjust(delta: number) {
    if (active) {
      adjust(delta);
      return;
    }
    setPicked(Math.max(MIN_SECONDS, Math.min(MAX_SECONDS, shown + delta)));
  }

  async function handleAddPreset() {
    const n = Number(newValue);
    if (!Number.isInteger(n) || n < MIN_SECONDS || n > MAX_SECONDS) {
      setActionError(`Poné un número entero entre ${MIN_SECONDS} y ${MAX_SECONDS} segundos`);
      return;
    }
    setActionError(null);
    try {
      await addPreset(n);
      setNewValue('');
      setAdding(false);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'No se pudo guardar el preset');
    }
  }

  async function handleRemovePreset(id: string) {
    setActionError(null);
    try {
      await removePreset(id);
      // Salir del modo edición al borrar el último: el botón "Listo" se va con la grilla
      // (solo se muestra si hay presets) y si no, el modo queda encendido sin forma de
      // apagarlo — el próximo preset que agregues nace con la × de borrar puesta.
      if (presets.length <= 1) setEditing(false);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'No se pudo borrar el preset');
    }
  }

  function cancelAdd() {
    setAdding(false);
    setNewValue('');
    setActionError(null);
  }

  // Solo dígitos, y el campo vacío NO se guarda.
  // Number('') es 0, así que con un `Number.isInteger(n) && n >= 0` a secas, borrar el campo
  // para reescribir el número guardaba 0 al instante y apagaba el descanso entre ejercicios
  // sin que el usuario lo pidiera. Number() además acepta '0x10' (16) y '1e2' (100).
  function handleRestBetween(raw: string) {
    setRestBetween(raw);
    if (!/^\d+$/.test(raw.trim())) return;
    const n = Number(raw.trim());
    if (n <= MAX_SECONDS) saveRestBetweenExercises(n);
  }

  const tileBase =
    'flex min-h-[52px] w-full cursor-pointer flex-col items-center justify-center rounded-xl ' +
    'border text-[15px] font-bold transition-colors active:scale-[0.97]';

  return (
    <Modal title="Cronómetro" onClose={onClose}>
      <div className="flex flex-col gap-5">
        {/* ─── Anillo + cuenta ─────────────────────────────────────────────── */}
        <div className="flex flex-col items-center gap-3.5">
          <div className="relative h-[148px] w-[148px]">
            <Ring progress={progress} done={done} />
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
              <span className="tabular text-[38px] font-extrabold tracking-tight text-fg">
                {clockOf(shown)}
              </span>
              <span className={`text-xs font-semibold ${done ? 'text-success' : 'text-brand'}`}>
                {!active
                  ? 'Listo para arrancar'
                  : done
                    ? '¡Listo!'
                    : running
                      ? 'Descansando'
                      : 'En pausa'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleAdjust(-15)}
              disabled={active && remaining <= 0}
              className="min-h-[48px] min-w-[62px] rounded-xl border border-border px-3.5 text-sm
                font-semibold text-muted transition-colors hover:border-brand hover:text-brand
                active:scale-95 disabled:pointer-events-none disabled:opacity-40"
            >
              −15s
            </button>
            <button
              type="button"
              onClick={handleMain}
              aria-label={
                !active ? 'Arrancar' : done ? 'Reiniciar' : running ? 'Pausar' : 'Reanudar'
              }
              className="flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white
                shadow-lg shadow-brand/30 transition-colors hover:bg-brand-strong active:scale-95"
            >
              {done ? (
                <RotateCcwIcon className="h-6 w-6" />
              ) : active && running ? (
                <PauseIcon className="h-6 w-6" />
              ) : (
                <PlayIcon className="h-6 w-6" />
              )}
            </button>
            <button
              type="button"
              onClick={() => handleAdjust(15)}
              className="min-h-[48px] min-w-[62px] rounded-xl border border-border px-3.5 text-sm
                font-semibold text-muted transition-colors hover:border-brand hover:text-brand
                active:scale-95"
            >
              +15s
            </button>
          </div>

          {active && (
            <Button variant="danger" onClick={close} className="min-h-[40px] text-sm">
              Cancelar descanso
            </Button>
          )}
        </div>

        {/* ─── Presets ─────────────────────────────────────────────────────── */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Presets</p>
            {status === 'ready' && presets.length > 0 && (
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="text-xs font-semibold text-brand transition-colors hover:text-brand-strong"
              >
                {editing ? 'Listo' : 'Editar'}
              </button>
            )}
          </div>

          {status === 'loading' && <Spinner />}

          {status === 'error' && (
            <StateView
              icon={<AlertTriangleIcon className="h-8 w-8 text-danger" />}
              title="No se pudieron cargar los presets"
              subtitle={error ?? undefined}
              action={
                <Button variant="ghost" onClick={() => void reload()}>
                  Reintentar
                </Button>
              }
            />
          )}

          {status === 'ready' && presets.length === 0 && !adding && (
            <StateView
              icon={<TimerIcon className="h-8 w-8" />}
              title="Todavía no hay presets"
              subtitle="Guardá los descansos que más usás, o importá una rutina y se guardan solos."
              action={<Button onClick={() => setAdding(true)}>Agregar preset</Button>}
            />
          )}

          {status === 'ready' && presets.length > 0 && (
            <div className="grid grid-cols-4 gap-2">
              {presets.map((p) => {
                const on = !active && shown === p.seconds;
                return (
                  <div key={p.id} className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setPicked(p.seconds);
                        preset(p.seconds);
                      }}
                      className={`${tileBase} ${
                        on
                          ? 'border-brand bg-brand-soft text-brand'
                          : 'border-border bg-transparent text-muted hover:border-brand hover:text-brand'
                      }`}
                    >
                      {formatPreset(p.seconds)}
                      {p.source === 'import' && (
                        <span className="mt-0.5 block h-[5px] w-[5px] rounded-full bg-accent" />
                      )}
                    </button>
                    {editing && (
                      <button
                        type="button"
                        aria-label={`Borrar preset de ${p.seconds} segundos`}
                        onClick={() => void handleRemovePreset(p.id)}
                        className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center
                          rounded-full border border-border bg-surface-2 text-danger shadow-card
                          transition-colors hover:bg-danger/10 active:scale-90"
                      >
                        <XIcon className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
              {!adding && (
                <button
                  type="button"
                  aria-label="Agregar preset"
                  onClick={() => setAdding(true)}
                  className={`${tileBase} border-dashed border-border bg-transparent text-xl text-muted
                    hover:border-brand hover:text-brand`}
                >
                  +
                </button>
              )}
            </div>
          )}

          {adding && (
            <div className="flex items-center gap-2">
              <input
                autoFocus
                inputMode="numeric"
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleAddPreset();
                  if (e.key === 'Escape') cancelAdd();
                }}
                placeholder="Segundos"
                className="tabular min-h-[48px] w-full min-w-0 flex-1 rounded-xl border border-border
                  bg-surface-lowest px-3 text-center text-base font-semibold text-fg
                  placeholder:text-muted/60 outline-none transition-colors focus:border-brand"
              />
              <Button variant="ghost" onClick={() => void handleAddPreset()} className="shrink-0 px-4">
                Guardar
              </Button>
              <Button variant="secondary" onClick={cancelAdd} className="shrink-0 px-4">
                Cancelar
              </Button>
            </div>
          )}

          {actionError && <p className="text-sm text-danger">{actionError}</p>}

          {status === 'ready' && presets.some((p) => p.source === 'import') && (
            <div className="flex items-center gap-2">
              <span className="block h-[5px] w-[5px] shrink-0 rounded-full bg-accent" />
              <span className="text-xs text-muted">Guardado solo desde una rutina importada</span>
            </div>
          )}
        </div>

        <div className="h-px bg-border" />

        {/* ─── Arranque automático ─────────────────────────────────────────── */}
        <div className="flex flex-col gap-3.5">
          <div className="flex items-start gap-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-fg">Arranque automático</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-muted">
                Al cargar una serie, el cronómetro arranca solo con el descanso del plan.
              </p>
            </div>
            <Toggle
              checked={autoStart}
              label="Arranque automático del cronómetro"
              onChange={(v) => {
                setAutoStart(v);
                saveAutoStart(v);
              }}
            />
          </div>

          <div
            className={`flex items-center gap-3.5 transition-opacity ${autoStart ? '' : 'opacity-45'}`}
          >
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-fg">Entre ejercicios</p>
              <p className="mt-0.5 text-[13px] text-muted">
                Al marcar la última serie. 0 = no arrancar nada.
              </p>
            </div>
            <input
              inputMode="numeric"
              value={restBetween}
              onChange={(e) => handleRestBetween(e.target.value)}
              aria-label="Segundos de descanso entre ejercicios"
              className="tabular min-h-[48px] w-[92px] shrink-0 rounded-xl border border-border
                bg-surface-lowest px-2 text-center text-[17px] font-semibold text-fg outline-none
                transition-colors focus:border-brand"
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
