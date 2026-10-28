import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, Clock, Weight, CheckCircle2, Bookmark, Sparkles, X, RefreshCw } from 'lucide-react';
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

    // Trigger celebratory particles safely
    let timerId: any = null;
    try {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#f59e0b', '#10b981', '#3b82f6', '#ec4899', '#ffffff'],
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-neutral-900 border border-amber-500/30 rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col space-y-4 sm:space-y-5 relative">
        {/* Top Close Button to prevent getting stuck */}
        <button
          onClick={handleFinish}
          className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white flex items-center justify-center transition"
          title="Cerrar y finalizar"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Celebration Header */}
        <div className="text-center space-y-2 pt-2 pr-6">
          <div className="w-14 h-14 sm:w-16 sm:h-16 mx-auto rounded-3xl bg-amber-400/10 border border-amber-400/30 text-amber-400 flex items-center justify-center shadow-lg shadow-amber-400/10">
            <Trophy className="w-7 h-7 sm:w-8 sm:h-8" />
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            ¡Entrenamiento Completado!
          </h2>
          <p className="text-xs sm:text-sm text-neutral-400 font-medium">
            Excelente sesión de {workout.title}. ¡Hierro conquistado!
          </p>
        </div>

        {/* Big Key Stats */}
        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
          <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-2xl text-center space-y-1">
            <div className="flex items-center justify-center text-neutral-400 gap-1 text-[11px] sm:text-xs">
              <Clock className="w-3.5 h-3.5" />
              <span>Tiempo</span>
            </div>
            <div className="font-mono text-lg sm:text-xl font-bold text-white tabular-nums">
              {minutes} <span className="text-[10px] sm:text-xs font-normal text-neutral-400">min</span>
            </div>
          </div>

          <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-2xl text-center space-y-1">
            <div className="flex items-center justify-center text-neutral-400 gap-1 text-[11px] sm:text-xs">
              <Weight className="w-3.5 h-3.5" />
              <span>Volumen</span>
            </div>
            <div className="font-mono text-lg sm:text-xl font-bold text-amber-400 tabular-nums">
              {workout.totalVolumeKg.toLocaleString()} <span className="text-[10px] sm:text-xs font-normal text-neutral-400">kg</span>
            </div>
          </div>

          <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-2xl text-center space-y-1">
            <div className="flex items-center justify-center text-neutral-400 gap-1 text-[11px] sm:text-xs">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Series</span>
            </div>
            <div className="font-mono text-lg sm:text-xl font-bold text-white tabular-nums">
              {workout.totalSets} <span className="text-[10px] sm:text-xs font-normal text-neutral-400">sets</span>
            </div>
          </div>
        </div>

        {/* PR Records if any */}
        {workout.personalRecords && workout.personalRecords.length > 0 && (
          <div className="p-3.5 sm:p-4 bg-gradient-to-br from-amber-950/40 to-neutral-950 border border-amber-500/30 rounded-2xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-wider">
              <Sparkles className="w-4 h-4" />
              <span>Nuevos Récords Personales (PRs)</span>
            </div>
            <div className="space-y-1.5">
              {workout.personalRecords.map((pr, i) => (
                <div key={i} className="flex items-center justify-between text-xs">
                  <span className="text-neutral-200 font-medium truncate max-w-[200px] sm:max-w-[240px]">
                    {pr.exerciseName}
                  </span>
                  <span className="font-mono font-bold text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-lg border border-amber-400/20">
                    🏆 {pr.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actualizar la rutina de origen */}
        {sourceRoutine && routineChanges.length > 0 && (
          <div className="p-3.5 sm:p-4 bg-sky-950/30 border border-sky-500/30 rounded-2xl space-y-3">
            <div className="flex items-start gap-2">
              <RefreshCw className="w-4 h-4 text-sky-400 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-white">Has cambiado «{sourceRoutine.title}» en este entreno</p>
                <ul className="mt-1 space-y-0.5">
                  {routineChanges.slice(0, 5).map((c, i) => (
                    <li key={i} className="text-[11px] text-neutral-300">• {c}</li>
                  ))}
                  {routineChanges.length > 5 && (
                    <li className="text-[11px] text-neutral-500">y {routineChanges.length - 5} cambios más</li>
                  )}
                </ul>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRoutineChoice('update')}
                className={`py-2.5 rounded-xl text-xs font-bold transition border ${
                  routineChoice === 'update'
                    ? 'bg-sky-500 border-sky-500 text-neutral-950'
                    : 'bg-neutral-900 border-neutral-700 text-neutral-200'
                }`}
              >
                {routineChoice === 'update' ? '✓ ' : ''}Actualizar rutina
              </button>
              <button
                type="button"
                onClick={() => setRoutineChoice('keep')}
                className={`py-2.5 rounded-xl text-xs font-bold transition border ${
                  routineChoice === 'keep'
                    ? 'bg-neutral-200 border-neutral-200 text-neutral-950'
                    : 'bg-neutral-900 border-neutral-700 text-neutral-200'
                }`}
              >
                {routineChoice === 'keep' ? '✓ ' : ''}Dejarla como estaba
              </button>
            </div>
          </div>
        )}

        {/* Optional: Save as routine */}
        <div className="p-3.5 sm:p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-3">
          <label className="flex items-center gap-2.5 cursor-pointer text-xs font-medium text-neutral-300">
            <input
              type="checkbox"
              checked={saveAsRoutine}
              onChange={(e) => setSaveAsRoutine(e.target.checked)}
              className="w-4 h-4 rounded text-amber-400 bg-neutral-900 border-neutral-700 focus:ring-0"
            />
            <Bookmark className="w-4 h-4 text-amber-400" />
            <span>Guardar esta sesión como una nueva rutina personalizada</span>
          </label>

          {saveAsRoutine && (
            <input
              type="text"
              value={routineName}
              onChange={(e) => setRoutineName(e.target.value)}
              placeholder="Nombre de la rutina..."
              className="w-full h-10 bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl px-3 text-xs text-white outline-none"
            />
          )}
        </div>

        {/* Action Button */}
        <button
          onClick={handleFinish}
          className="w-full h-12 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-sm rounded-2xl shadow-xl shadow-amber-400/20 active:scale-[0.98] transition flex items-center justify-center gap-2"
        >
          <span>Guardar en Historial y Finalizar</span>
        </button>
      </div>
    </div>
  );
};
