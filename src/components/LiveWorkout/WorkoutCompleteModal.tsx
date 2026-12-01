import { fitTypes, storedTypes, typesSummary } from '../../utils/setTypes';
import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, RefreshCw, Check } from 'lucide-react';
import { haptics } from '../../utils/haptics';
import { CompletedWorkout, RoutineTemplate } from '../../types/gym';
import { sound } from '../../utils/sound';
import { storage } from '../../utils/storage';
import { widgetBridge } from '../../utils/widgetBridge';

type RoutineItem = RoutineTemplate['exercises'][number];

/** Qué ha cambiado en el entreno respecto a la rutina de la que salió */
function diffWithRoutine(routine: RoutineTemplate, workout: CompletedWorkout): string[] {
  const changes: string[] = [];
  const nameOf = (id: string) =>
    workout.exercises.find((e) => e.exerciseId === id)?.exercise.name ||
    storage.getExercises().find((e) => e.id === id)?.name ||
    'Ejercicio';
  const done = workout.exercises.filter((e) => e.sets.length > 0);
  const wIds = done.map((e) => e.exerciseId);
  const rIds = routine.exercises.map((e) => e.exerciseId);

  wIds.filter((id) => !rIds.includes(id)).forEach((id) => changes.push(`Añadido: ${nameOf(id)}`));
  rIds.filter((id) => !wIds.includes(id)).forEach((id) => changes.push(`Quitado: ${nameOf(id)}`));

  const common = wIds.filter((id) => rIds.includes(id));
  const rCommon = rIds.filter((id) => wIds.includes(id));
  if (common.join() !== rCommon.join()) changes.push('Orden de los ejercicios');

  const pairs = (list: { exerciseId: string; supersetId?: string }[]) =>
    list
      .slice(0, -1)
      .map((e, i) => (e.supersetId && e.supersetId === list[i + 1].supersetId ? `${e.exerciseId}>${list[i + 1].exerciseId}` : ''))
      .filter(Boolean)
      .join();
  if (pairs(done) !== pairs(routine.exercises)) changes.push('Superseries');

  done.forEach((we) => {
    const old = routine.exercises.find((e) => e.exerciseId === we.exerciseId);
    if (!old) return;
    if (old.targetSets !== we.sets.length) {
      changes.push(`${we.exercise.name}: ${old.targetSets} → ${we.sets.length} series`);
    } else if (
      fitTypes(old.setTypes, old.targetSets).join() !== we.sets.map((s) => s.type || 'normal').join() &&
      (old.setTypes || we.sets.some((s) => s.type && s.type !== 'normal'))
    ) {
      changes.push(`${we.exercise.name}: tipos de serie (${typesSummary(we.sets.map((s) => s.type || 'normal'), we.sets.length)})`);
    }
    if (we.exercise.equipment === 'polea' && (old.cableId || undefined) !== (we.cableId || undefined)) {
      changes.push(`${we.exercise.name}: ahora en ${storage.getCableName(we.cableId) || 'polea sin especificar'}`);
    }
  });
  return changes;
}

function buildUpdatedRoutine(routine: RoutineTemplate, workout: CompletedWorkout): RoutineTemplate {
  const pool = [...routine.exercises];
  const exercises: RoutineItem[] = workout.exercises
    .filter((we) => we.sets.length > 0)
    .map((we) => {
      const idx = pool.findIndex((e) => e.exerciseId === we.exerciseId);
      const old = idx >= 0 ? pool.splice(idx, 1)[0] : undefined;
      const firstDone = we.sets.find((s) => s.completed) || we.sets[0];
      return {
        exerciseId: we.exerciseId,
        targetSets: we.sets.length,
        setTypes: storedTypes(we.sets.map((s) => s.type || 'normal'), we.sets.length),
        defaultReps: old?.defaultReps ?? we.repsMax ?? firstDone?.reps ?? 10,
        defaultWeight: old?.defaultWeight ?? firstDone?.weight ?? 0,
        restSeconds: we.restSeconds ?? old?.restSeconds ?? 90,
        notes: old?.notes,
        repsMin: old?.repsMin ?? we.repsMin,
        repsMax: old?.repsMax ?? we.repsMax,
        cableId: we.exercise.equipment === 'polea' ? we.cableId : old?.cableId,
        supersetId: we.supersetId,
      };
    });
  return { ...routine, exercises };
}

interface WorkoutCompleteModalProps {
  workout: CompletedWorkout;
  isOpen: boolean;
  onClose: () => void;
}

export const WorkoutCompleteModal: React.FC<WorkoutCompleteModalProps> = ({
  workout,
  isOpen,
  onClose,
}) => {
  const [saveAsRoutine, setSaveAsRoutine] = useState(false);
  const [routineName, setRoutineName] = useState(workout.title);

  // ¿Has cambiado la rutina durante el entreno?
  const [sourceRoutine] = useState<RoutineTemplate | undefined>(() =>
    workout.routineSourceId ? storage.getRoutines().find((r) => r.id === workout.routineSourceId) : undefined
  );
  const [routineChanges] = useState<string[]>(() =>
    sourceRoutine ? diffWithRoutine(sourceRoutine, workout) : []
  );
  const [routineChoice, setRoutineChoice] = useState<'update' | 'keep' | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    sound.playVictory();
    haptics.success();

    // Trigger celebratory particles safely
    let timerId: any = null;
    try {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#F5A524', '#FFC35C', '#3FB68B', '#ffffff'],
        disableForReducedMotion: true,
      });

      // Crucial: Clear canvas after 2.2 seconds so it never freezes on screen in Android WebView
      timerId = setTimeout(() => {
        try {
          confetti.reset();
        } catch {}
      }, 2200);
    } catch {
      // Safe fallback
    }

    // Cleanup on unmount or close: remove all confetti canvases
    return () => {
      if (timerId) clearTimeout(timerId);
      try {
        confetti.reset();
        document.querySelectorAll('canvas').forEach((c) => {
          if (c.style.position === 'fixed' && !c.id) {
            c.remove();
          }
        });
      } catch {}
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const minutes = Math.floor(workout.durationSeconds / 60);

  const handleFinish = () => {
    // Explicitly reset and clean any confetti canvas
    try {
      confetti.reset();
      document.querySelectorAll('canvas').forEach((c) => {
        if (c.style.position === 'fixed' && !c.id) {
          c.remove();
        }
      });
    } catch {}

    if (sourceRoutine && routineChoice === 'update') {
      storage.saveRoutine(buildUpdatedRoutine(sourceRoutine, workout));
    }

    if (saveAsRoutine && routineName.trim()) {
      storage.saveRoutine({
        id: `routine_${Date.now()}`,
        title: routineName.trim(),
        description: `Creada a partir del entrenamiento del ${new Date().toLocaleDateString('es-ES')}`,
        folder: 'Mis Rutinas',
        color: '#f59e0b',
        exercises: workout.exercises.map((e) => ({
          exerciseId: e.exerciseId,
          targetSets: e.sets.filter((s) => s.completed).length || 3,
          setTypes: storedTypes(e.sets.filter((s) => s.completed).map((s) => s.type || 'normal'), e.sets.filter((s) => s.completed).length),
          defaultReps: e.sets.find((s) => s.completed)?.reps || 10,
          defaultWeight: e.sets.find((s) => s.completed)?.weight || 20,
          restSeconds: e.restSeconds ?? 90,
          repsMin: e.repsMin,
          repsMax: e.repsMax,
          supersetId: e.supersetId,
          cableId: e.cableId,
          notes: e.routineNotes,
        })),
      });
    }

    // Sync widget data
    widgetBridge.syncWidgetData();

    onClose();
  };

  const fmtVol = workout.totalVolumeKg >= 10000 ? `${(workout.totalVolumeKg / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} t` : `${workout.totalVolumeKg.toLocaleString('es-ES')} kg`;
  const best = workout.exercises
    .map((e) => {
      const top = e.sets.filter((s) => s.completed && s.weight > 0).sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0];
      return { name: e.exercise.name, sets: e.sets.filter((s) => s.completed).length, top };
    })
    .filter((x) => x.sets > 0);

  return (
    <div className="fixed inset-0 z-[60] bg-neutral-950 overflow-y-auto animate-screen">
      <div
        className="max-w-lg mx-auto px-4 space-y-6"
        style={{ paddingTop: 'calc(2rem + env(safe-area-inset-top))', paddingBottom: 'calc(7rem + env(safe-area-inset-bottom))' }}
      >
        <div className="flex flex-col items-center text-center gap-3">
          <span className="w-16 h-16 rounded-[20px] bg-amber-400 text-neutral-950 flex items-center justify-center animate-pop">
            <Check className="w-8 h-8" strokeWidth={3} />
          </span>
          <div className="space-y-1">
            <h1 className="screen-title">¡Entreno hecho!</h1>
            <p className="text-[15px] text-neutral-400">{workout.title}</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            [`${minutes}`, 'minutos'],
            [fmtVol, 'volumen'],
            [String(workout.totalSets), 'series'],
          ].map(([v, l]) => (
            <div key={l} className="bg-neutral-900 rounded-2xl px-3 py-3 text-center">
              <p className="font-mono text-[26px] leading-8 font-bold text-white">{v}</p>
              <p className="text-xs text-neutral-500">{l}</p>
            </div>
          ))}
        </div>

        {workout.personalRecords && workout.personalRecords.length > 0 && (
          <section className="space-y-2">
            <h2 className="section-label text-amber-400">
              {workout.personalRecords.length === 1 ? 'Nuevo récord' : `${workout.personalRecords.length} récords nuevos`}
            </h2>
            <div className="bg-amber-950 border border-amber-900 rounded-2xl divide-y divide-amber-900/60">
              {workout.personalRecords.map((pr, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-3">
                  <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
                  <span className="flex-1 min-w-0 text-[15px] text-white truncate">{pr.exerciseName}</span>
                  <span className="font-mono text-[15px] font-semibold text-amber-300 shrink-0">{pr.value}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {best.length > 0 && (
          <section className="space-y-2">
            <h2 className="section-label">Ejercicios</h2>
            <div className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
              {best.map((b, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] text-white truncate">{b.name}</span>
                    <span className="block text-xs text-neutral-500">{b.sets} series</span>
                  </span>
                  {b.top && (
                    <span className="font-mono text-[15px] text-neutral-300 shrink-0">
                      {b.top.weight} × {b.top.reps}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {sourceRoutine && routineChanges.length > 0 && (
          <section className="bg-neutral-900 rounded-2xl p-4 space-y-3">
            <div className="flex items-start gap-3">
              <span className="w-9 h-9 rounded-[10px] bg-[#0F2233] text-[#8FB4FF] flex items-center justify-center shrink-0">
                <RefreshCw className="w-[18px] h-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-white">¿Guardar los cambios en «{sourceRoutine.title}»?</p>
                <ul className="mt-1 space-y-0.5">
                  {routineChanges.slice(0, 5).map((c, i) => (
                    <li key={i} className="text-[13px] text-neutral-400">· {c}</li>
                  ))}
                  {routineChanges.length > 5 && <li className="text-[13px] text-neutral-500">y {routineChanges.length - 5} más</li>}
                </ul>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['update', 'Actualizar'],
                  ['keep', 'Dejarla igual'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setRoutineChoice(id)}
                  aria-pressed={routineChoice === id}
                  className={`h-11 rounded-xl text-sm font-semibold border ${
                    routineChoice === id ? 'border-amber-400 bg-neutral-800 text-white' : 'border-neutral-700 text-neutral-300'
                  }`}
                >
                  {routineChoice === id ? '✓ ' : ''}
                  {label}
                </button>
              ))}
            </div>
          </section>
        )}

        {!sourceRoutine && (
          <section className="bg-neutral-900 rounded-2xl p-4 space-y-3">
            <label className="flex items-center gap-3">
              <span className="flex-1">
                <span className="block text-[15px] text-white">Guardar como rutina</span>
                <span className="block text-xs text-neutral-500">Para repetir este entreno otro día</span>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={saveAsRoutine}
                onChange={(e) => setSaveAsRoutine(e.target.checked)}
                className="sr-only"
              />
              <span aria-hidden="true" className={`relative w-[50px] h-[30px] rounded-full transition-colors ${saveAsRoutine ? 'bg-amber-400' : 'bg-neutral-700'}`}>
                <span className={`absolute top-[3px] w-6 h-6 rounded-full bg-white transition-all ${saveAsRoutine ? 'left-[23px]' : 'left-[3px]'}`} />
              </span>
            </label>
            {saveAsRoutine && (
              <input
                type="text"
                value={routineName}
                onChange={(e) => setRoutineName(e.target.value)}
                placeholder="Nombre de la rutina"
                aria-label="Nombre de la rutina"
                className="w-full h-12 bg-neutral-950 border border-neutral-700 focus:border-amber-400 rounded-xl px-3.5 text-[15px] text-white outline-none"
              />
            )}
          </section>
        )}
      </div>

      <div
        className="fixed bottom-0 left-0 right-0 bg-neutral-950/95 backdrop-blur border-t border-neutral-900 px-4 pt-3"
        style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
      >
        <button
          onClick={handleFinish}
          className="max-w-lg mx-auto w-full h-[54px] rounded-[14px] bg-amber-400 text-neutral-950 text-base font-bold flex items-center justify-center"
        >
          Hecho
        </button>
      </div>
    </div>
  );
};
