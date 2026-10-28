import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Plus,
  Trash2,
  Check,
  MoreVertical,
  Layers,
  ChevronDown,
  Dumbbell,
  Timer as TimerIcon,
  Sparkles,
  Play,
  History,
  Trophy,
  TrendingUp,
  Target,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  ActiveWorkout,
  WorkoutExercise,
  WorkoutSet,
  SetType,
  Exercise,
  CompletedWorkout,
} from '../../types/gym';
import { storage } from '../../utils/storage';
import { sound } from '../../utils/sound';
import { widgetBridge } from '../../utils/widgetBridge';
import { competitionService } from '../../utils/competitionService';
import { ExercisePickerModal } from './ExercisePickerModal';
import { PlateCalculatorModal } from './PlateCalculatorModal';
import { RestTimerPill } from './RestTimerPill';
import { WorkoutCompleteModal } from './WorkoutCompleteModal';
import { ExerciseVideoModal } from '../Exercises/ExerciseVideoModal';
import { NumericInput } from '../common/NumericInput';
import { notificationService } from '../../utils/notificationService';
import { CablePicker } from '../common/CablePicker';
import { buildFreshExercise, cableFilterFor } from '../../utils/workoutBuilder';
import { cleanSupersets, isLinkedWithNext, supersetLabels, toggleLinkWithNext } from '../../utils/supersets';
import { weightIncrement } from '../../utils/progression';
import { Link2, Link2Off } from 'lucide-react';
import { formatRepRange, getProgressionSuggestion, ProgressionSuggestion } from '../../utils/progression';

const REST_TIMER_KEY = 'irontrack_rest_timer';
type RestTimerState = { endsAt: number; total: number };

const loadRestTimer = (): RestTimerState | null => {
  try {
    const raw = localStorage.getItem(REST_TIMER_KEY);
    if (!raw) return null;
    const t = JSON.parse(raw) as RestTimerState;
    // Si terminó hace más de 10 s, no lo recuperamos
    return t && t.endsAt > Date.now() - 10000 ? t : null;
  } catch {
    return null;
  }
};

interface ActiveWorkoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onWorkoutCompleted?: (workout: CompletedWorkout) => void;
}

export const ActiveWorkoutModal: React.FC<ActiveWorkoutModalProps> = ({
  isOpen,
  onClose,
  onWorkoutCompleted,
}) => {
  const [workout, setWorkout] = useState<ActiveWorkout | null>(() => storage.getActiveWorkout());
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Modals state
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [activePlateCalcWeight, setActivePlateCalcWeight] = useState<number | null>(null);
  const [activePlateTargetSet, setActivePlateTargetSet] = useState<{ exId: string; setId: string } | null>(null);

  // Rest Timer state (basado en la hora de fin; sobrevive a minimizar la pantalla)
  const [restTimer, setRestTimer] = useState<RestTimerState | null>(loadRestTimer);

  // Aviso de récord en directo
  const [prToast, setPrToast] = useState<{ id: number; exercise: string; text: string } | null>(null);

  const saveRestTimer = (t: RestTimerState | null) => {
    setRestTimer(t);
    try {
      if (t) localStorage.setItem(REST_TIMER_KEY, JSON.stringify(t));
      else localStorage.removeItem(REST_TIMER_KEY);
    } catch {
      /* ignorar */
    }
    if (t) notificationService.scheduleRestEnd(t.endsAt);
    else notificationService.cancelRestEnd();
  };

  const startRest = (seconds: number) => {
    if (seconds <= 0) return saveRestTimer(null);
    saveRestTimer({ endsAt: Date.now() + seconds * 1000, total: seconds });
  };

  const adjustRest = (delta: number) => {
    if (!restTimer) return;
    const minEnd = Date.now() + 5000; // nunca menos de 5 s al restar
    const endsAt = Math.max(minEnd, restTimer.endsAt + delta * 1000);
    const remaining = Math.ceil((endsAt - Date.now()) / 1000);
    saveRestTimer({ endsAt, total: Math.max(remaining, restTimer.total + delta, 5) });
  };

  // Completed summary modal
  const [completedWorkoutData, setCompletedWorkoutData] = useState<CompletedWorkout | null>(null);

  // Discard confirmation
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  // Live video preview modal
  const [liveVideoExercise, setLiveVideoExercise] = useState<Exercise | null>(null);

  // Exercise history modal
  const [exerciseHistoryTarget, setExerciseHistoryTarget] = useState<Exercise | null>(null);

  // Synchronize with storage on open
  useEffect(() => {
    if (isOpen) {
      const active = storage.getActiveWorkout();
      if (active) {
        setWorkout(active);
        const elapsed = Math.floor((Date.now() - active.startTime) / 1000);
        setElapsedSeconds(Math.max(0, elapsed));
      }
    }
  }, [isOpen]);

  // Elapsed timer ticker
  useEffect(() => {
    if (!isOpen || !workout) return;
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - workout.startTime) / 1000);
      setElapsedSeconds(Math.max(0, elapsed));
    }, 1000);
    return () => clearInterval(interval);
  }, [isOpen, workout]);

  // Ocultar el aviso de récord tras unos segundos
  useEffect(() => {
    if (!prToast) return;
    const t = setTimeout(() => setPrToast(null), 4000);
    return () => clearTimeout(t);
  }, [prToast]);

  // Persist workout changes
  const updateWorkout = (raw: ActiveWorkout) => {
    const updated = { ...raw, exercises: cleanSupersets(raw.exercises) };
    setWorkout(updated);
    storage.saveActiveWorkout(updated);
  };

  // Sugerencias de sobrecarga progresiva (se calculan solo cuando cambia el ejercicio/polea/rango)
  const suggestionKey = (workout?.exercises || [])
    .map((e) => `${e.id}|${e.cableId || ''}|${e.repsMin || ''}|${e.repsMax || ''}`)
    .join(',');
  const suggestions = useMemo(() => {
    const map: Record<string, ProgressionSuggestion | null> = {};
    (workout?.exercises || []).forEach((e) => {
      const prevSets = storage.getPreviousSetsForExercise(e.exerciseId, cableFilterFor(e.exercise, e.cableId));
      map[e.id] = getProgressionSuggestion({
        equipment: e.exercise.equipment,
        prevSets,
        repsMin: e.repsMin,
        repsMax: e.repsMax,
      });
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestionKey]);
  const [appliedSuggestions, setAppliedSuggestions] = useState<Record<string, boolean>>({});
  const [showRirHelp, setShowRirHelp] = useState<string | null>(null);

  if (!isOpen || !workout) return null;

  const ssLabels = supersetLabels(workout.exercises);

  // Columnas: serie | anterior | kg | reps | rir | ✓ | borrar
  const setGridClass = 'grid grid-cols-[1.75rem_minmax(0,1fr)_3.75rem_3.25rem_2.5rem_2.25rem_1.25rem] gap-1.5';

  const formatElapsed = (sec: number) => {
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const secs = sec % 60;
    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Add exercise to workout with per-series historical matching
  const handleAddExercise = (exercise: Exercise) => {
    const updated = {
      ...workout,
      exercises: [...workout.exercises, buildFreshExercise(exercise)],
    };
    updateWorkout(updated);
  };

  // Cambiar de polea: se recargan los pesos "anteriores" de esa polea
  const handleChangeCable = (exId: string, cableId: string | undefined) => {
    const updated = {
      ...workout,
      exercises: workout.exercises.map((e) => {
        if (e.id !== exId) return e;
        const prevSets = storage.getPreviousSetsForExercise(e.exerciseId, cableFilterFor(e.exercise, cableId));
        const sets = e.sets.map((s, idx) => {
          const p = prevSets[idx] || (prevSets.length > 0 ? prevSets[prevSets.length - 1] : null);
          if (s.completed) return { ...s, previousWeight: p?.weight, previousReps: p?.reps };
          // Si el peso era el que venía de la otra polea (no lo habías tocado), lo cambiamos
          const untouched = s.previousWeight !== undefined && s.weight === s.previousWeight;
          return {
            ...s,
            weight: untouched || s.weight === 0 ? p?.weight ?? s.weight : s.weight,
            reps: untouched && p ? p.reps : s.reps,
            previousWeight: p?.weight,
            previousReps: p?.reps,
          };
        });
        return { ...e, cableId, sets };
      }),
    };
    setAppliedSuggestions((prev) => ({ ...prev, [exId]: false }));
    updateWorkout(updated);
  };

  // Aplicar la sugerencia de subir peso a las series que quedan
  const handleApplySuggestion = (exId: string, sug: ProgressionSuggestion) => {
    if (sug.weight === undefined) return;
    const updated = {
      ...workout,
      exercises: workout.exercises.map((e) =>
        e.id !== exId
          ? e
          : {
              ...e,
              sets: e.sets.map((s) =>
                s.completed || s.type === 'calentamiento'
                  ? s
                  : { ...s, weight: sug.weight as number, reps: sug.reps ?? s.reps }
              ),
            }
      ),
    };
    setAppliedSuggestions((prev) => ({ ...prev, [exId]: true }));
    updateWorkout(updated);
  };

  // Remove exercise
  const handleRemoveExercise = (exId: string) => {
    const updated = {
      ...workout,
      exercises: workout.exercises.filter((e) => e.id !== exId),
    };
    updateWorkout(updated);
  };

  // Add Set to exercise matching previous series
  // Drop set: serie extra justo después, con ~20 % menos de peso y sin descanso
  const handleAddDropSet = (exId: string) => {
    const ex = workout.exercises.find((e) => e.id === exId);
    if (!ex) return;
    const last = ex.sets[ex.sets.length - 1];
    const step = weightIncrement(ex.exercise.equipment, last?.weight || 0);
    const dropped = last && last.weight > 0 ? Math.max(0, Math.round((last.weight * 0.8) / step) * step) : 0;
    const newSet: WorkoutSet = {
      id: `s_${Date.now()}_d${ex.sets.length + 1}`,
      type: 'dropset',
      weight: dropped,
      reps: last?.reps || 10,
      completed: false,
    };
    updateWorkout({
      ...workout,
      exercises: workout.exercises.map((e) => (e.id === exId ? { ...e, sets: [...e.sets, newSet] } : e)),
    });
  };

  const handleToggleSuperset = (index: number) => {
    updateWorkout({ ...workout, exercises: toggleLinkWithNext(workout.exercises, index) });
  };

  const handleAddSet = (exId: string) => {
    const ex = workout.exercises.find((e) => e.id === exId);
    if (!ex) return;

    const lastSet = ex.sets[ex.sets.length - 1];
    const prevSets = storage.getPreviousSetsForExercise(ex.exerciseId, cableFilterFor(ex.exercise, ex.cableId));
    const setIdx = ex.sets.length;
    const matchingPrev = prevSets[setIdx] || (prevSets.length > 0 ? prevSets[prevSets.length - 1] : null);

    const newSet: WorkoutSet = {
      id: `s_${Date.now()}_${ex.sets.length + 1}`,
      type: 'normal',
      weight: lastSet ? lastSet.weight : (matchingPrev?.weight ?? 0),
      reps: lastSet ? lastSet.reps : (matchingPrev?.reps ?? 10),
      completed: false,
      previousWeight: matchingPrev?.weight,
      previousReps: matchingPrev?.reps,
    };

    const updated = {
      ...workout,
      exercises: workout.exercises.map((e) => {
        if (e.id === exId) {
          return { ...e, sets: [...e.sets, newSet] };
        }
        return e;
      }),
    };
    updateWorkout(updated);
  };

  // Remove Set
  const handleRemoveSet = (exId: string, setId: string) => {
    const updated = {
      ...workout,
      exercises: workout.exercises.map((e) => {
        if (e.id === exId) {
          return { ...e, sets: e.sets.filter((s) => s.id !== setId) };
        }
        return e;
      }),
    };
    updateWorkout(updated);
  };

  // Update Set details
  const handleUpdateSet = (
    exId: string,
    setId: string,
    field: keyof WorkoutSet,
    val: unknown
  ) => {
    const updated = {
      ...workout,
      exercises: workout.exercises.map((e) => {
        if (e.id === exId) {
          return {
            ...e,
            sets: e.sets.map((s) => {
              if (s.id === setId) {
                return { ...s, [field]: val };
              }
              return s;
            }),
          };
        }
        return e;
      }),
    };
    updateWorkout(updated);
  };

  // ¿Esta serie bate tu récord? (peso máximo o 1RM estimado)
  const checkLivePersonalRecord = (ex: WorkoutExercise, set: WorkoutSet) => {
    if (set.weight <= 0 || set.reps <= 0 || set.type === 'calentamiento') return;
    const pr = storage.getRecordFor(ex.exerciseId, ex.cableId);
    if (!pr) return; // primera vez que haces el ejercicio: aún no hay récord que batir

    const e1rm = (w: number, r: number) => Math.round(w * (1 + r / 30));
    const others = ex.sets.filter((s) => s.id !== set.id && s.completed && s.weight > 0 && s.reps > 0);
    const bestWeight = Math.max(pr.maxWeight || 0, ...others.map((s) => s.weight));
    const best1rm = Math.max(pr.estimatedOneRepMax || 0, ...others.map((s) => e1rm(s.weight, s.reps)));

    let text: string | null = null;
    if (set.weight > bestWeight) {
      text = `Nuevo récord de peso: ${set.weight} kg × ${set.reps}`;
    } else if (e1rm(set.weight, set.reps) > best1rm) {
      text = `Nuevo récord de 1RM estimado: ${e1rm(set.weight, set.reps)} kg`;
    }
    if (!text) return;

    sound.playVictory();
    try {
      navigator.vibrate?.([80, 60, 80, 60, 160]);
      confetti({ particleCount: 70, spread: 70, origin: { y: 0.3 }, zIndex: 9999 });
    } catch {
      /* ignorar */
    }
    setPrToast({ id: Date.now(), exercise: ex.exercise.name, text });
  };

  // Check/uncheck set
  const handleToggleCompleteSet = (exId: string, setId: string) => {
    const ex = workout.exercises.find((e) => e.id === exId);
    const set = ex?.sets.find((s) => s.id === setId);
    if (!set) return;

    const willBeCompleted = !set.completed;
    sound.playCheck();

    const updated = {
      ...workout,
      exercises: workout.exercises.map((e) => {
        if (e.id === exId) {
          return {
            ...e,
            sets: e.sets.map((s) => {
              if (s.id === setId) {
                return { ...s, completed: willBeCompleted };
              }
              return s;
            }),
          };
        }
        return e;
      }),
    };
    updateWorkout(updated);

    // If checked, trigger rest timer and sync with live duel if active
    if (willBeCompleted) {
      // Sin descanso entre las series de un drop set ni entre ejercicios de una superserie
      const exIdx = workout.exercises.findIndex((e) => e.id === exId);
      const nextSet = ex?.sets[ex.sets.findIndex((s) => s.id === setId) + 1];
      const goesToDrop = nextSet?.type === 'dropset' && !nextSet.completed;
      const goesToSuperset = isLinkedWithNext(workout.exercises, exIdx);
      if (!goesToDrop && !goesToSuperset) {
        startRest(ex?.restSeconds ?? 90);
      }

      if (ex) checkLivePersonalRecord(ex, set);

      if (competitionService.getCurrentRoomCode() && ex) {
        competitionService.logSet(ex.exercise.name, set.weight, set.reps);
      }
    }
  };

  // Calculate stats in real-time
  const totalVolumeKg = workout.exercises.reduce((sum, e) => {
    return (
      sum +
      e.sets.reduce((sSum, s) => {
        if (s.completed && s.weight > 0 && s.reps > 0) {
          return sSum + s.weight * s.reps;
        }
        return sSum;
      }, 0)
    );
  }, 0);

  const completedSetsCount = workout.exercises.reduce((sum, e) => {
    return sum + e.sets.filter((s) => s.completed).length;
  }, 0);

  const totalRepsCount = workout.exercises.reduce((sum, e) => {
    return (
      sum +
      e.sets.reduce((rSum, s) => (s.completed ? rSum + (s.reps || 0) : rSum), 0)
    );
  }, 0);

  // Finish workout session
  const handleFinishWorkout = () => {
    const brokenPRs: { exerciseName: string; type: 'weight' | 'reps' | 'volume'; value: string }[] = [];

    workout.exercises.forEach((we) => {
      we.sets.forEach((set) => {
        if (!set.completed || set.weight <= 0) return;
        const currentPr = storage.getRecordFor(we.exerciseId, we.cableId);
        if (!currentPr || set.weight > currentPr.maxWeight) {
          if (!brokenPRs.some((p) => p.exerciseName === we.exercise.name && p.type === 'weight')) {
            brokenPRs.push({
              exerciseName: we.exercise.name,
              type: 'weight',
              value: `${set.weight} kg (${set.reps} reps)`,
            });
          }
        }
      });
    });

    const now = Date.now();
    const duration = Math.max(60, Math.floor((now - workout.startTime) / 1000));

    const completed: CompletedWorkout = {
      id: `workout_${now}`,
      title: workout.title || 'Entrenamiento',
      startTime: workout.startTime,
      endTime: now,
      durationSeconds: duration,
      exercises: workout.exercises,
      totalVolumeKg,
      totalSets: completedSetsCount,
      totalReps: totalRepsCount,
      personalRecords: brokenPRs,
      notes: workout.notes,
      routineSourceId: workout.routineSourceId,
    };

    // Quitar temporizador de descanso pendiente
    saveRestTimer(null);

    // Save to storage
    storage.saveCompletedWorkout(completed);

    // Ya has entrenado hoy: quitar el recordatorio de hoy
    notificationService.scheduleDailyReminder().catch(() => {});
    storage.saveActiveWorkout(null);

    // Sync widget data
    widgetBridge.syncWidgetData();

    // Finish online duel if active
    if (competitionService.getCurrentRoomCode()) {
      competitionService.finishWorkout();
    }

    // Show celebration modal
    setCompletedWorkoutData(completed);
    if (onWorkoutCompleted) {
      onWorkoutCompleted(completed);
    }
  };

  const handleDiscard = () => {
    saveRestTimer(null);
    storage.saveActiveWorkout(null);
    setWorkout(null);
    setShowDiscardConfirm(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 bg-neutral-950 flex flex-col overflow-hidden animate-in fade-in duration-200">
      {/* Top Header Bar */}
      <header
        className="px-3 sm:px-4 border-b border-neutral-800 bg-neutral-900/90 backdrop-blur-md flex items-center justify-between gap-2 shrink-0 z-10"
        style={{ paddingTop: 'env(safe-area-inset-top)', minHeight: '4rem' }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            onClick={onClose}
            className="w-10 h-10 shrink-0 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white flex items-center justify-center transition"
            title="Minimizar (el entrenamiento sigue activo)"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
          <div className="min-w-0 flex-1">
            <input
              type="text"
              value={workout.title}
              onChange={(e) => updateWorkout({ ...workout, title: e.target.value })}
              className="w-full font-bold text-base text-white bg-transparent border-b border-transparent focus:border-amber-400 outline-none truncate"
            />
            <div className="flex items-center gap-1.5 text-xs font-mono text-amber-400 font-semibold whitespace-nowrap">
              <TimerIcon className="w-3.5 h-3.5 animate-pulse shrink-0" />
              <span>{formatElapsed(elapsedSeconds)}</span>
              <span className="text-neutral-500">·</span>
              <span className="text-neutral-400 truncate">{completedSetsCount} series</span>
            </div>
          </div>
        </div>

        <button
          onClick={() => setShowDiscardConfirm(true)}
          className="shrink-0 px-2.5 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/10 rounded-xl transition"
        >
          Descartar
        </button>
      </header>

      {/* Main Exercises Scroll Area */}
      <main className="flex-1 overflow-y-auto p-2.5 sm:p-4 space-y-4 pb-36">
        {workout.exercises.length === 0 ? (
          <div className="text-center py-20 px-4 space-y-4">
            <div className="w-16 h-16 mx-auto rounded-3xl bg-neutral-900 border border-neutral-800 flex items-center justify-center text-amber-400">
              <Dumbbell className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white">Comienza añadiendo tu primer ejercicio</h3>
              <p className="text-xs text-neutral-400 max-w-sm mx-auto">
                Selecciona entre más de 120 ejercicios o crea el tuyo propio. Puedes registrar pesos, series y descansos.
              </p>
            </div>
            <button
              onClick={() => setIsPickerOpen(true)}
              className="px-5 py-3 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded-2xl shadow-xl shadow-amber-400/20 inline-flex items-center gap-2 transition active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Añadir Ejercicio</span>
            </button>
          </div>
        ) : (
          workout.exercises.map((exItem, exIndex) => (
            <React.Fragment key={exItem.id}>
            <div
              className={`bg-neutral-900 border rounded-3xl p-3 sm:p-5 shadow-lg space-y-3 ${
                exItem.supersetId && ssLabels[exItem.supersetId] ? 'border-violet-500/50' : 'border-neutral-800'
              }`}
            >
              {/* Exercise Card Header */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 shrink-0 rounded-xl bg-amber-400/10 text-amber-400 flex items-center justify-center font-bold text-xs">
                    {exIndex + 1}
                  </div>
                  <div className="min-w-0">
                    {exItem.supersetId && ssLabels[exItem.supersetId] && (
                      <span className="inline-block mb-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-300 bg-violet-500/15 border border-violet-500/30 rounded-md px-1.5 py-px">
                        Superserie {ssLabels[exItem.supersetId]}
                      </span>
                    )}
                    <h3 className="text-[15px] font-bold text-white leading-tight break-words">
                      {exItem.exercise.name}
                    </h3>
                    <div className="flex items-center gap-2 text-[11px] text-neutral-400 capitalize">
                      <span>{exItem.exercise.category}</span>
                      <span>·</span>
                      <span className="text-neutral-500">{exItem.exercise.equipment.replace('_', ' ')}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center shrink-0 -mr-1">
                  <button
                    onClick={() => setExerciseHistoryTarget(exItem.exercise)}
                    className="p-1.5 sm:p-2 text-neutral-400 hover:text-amber-400 hover:bg-neutral-800 rounded-xl transition"
                    title="Ver historial de pesos anteriores de este ejercicio"
                  >
                    <History className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setLiveVideoExercise(exItem.exercise)}
                    className="p-1.5 sm:p-2 text-amber-400 hover:text-amber-300 hover:bg-neutral-800 rounded-xl transition"
                    title="Ver técnica y video tutorial"
                  >
                    <Play className="w-4 h-4 fill-current" />
                  </button>
                  <button
                    onClick={() => {
                      const firstSet = exItem.sets[0];
                      setActivePlateCalcWeight(firstSet?.weight || 60);
                      setActivePlateTargetSet({ exId: exItem.id, setId: firstSet?.id || '' });
                    }}
                    className="p-1.5 sm:p-2 text-neutral-400 hover:text-amber-400 hover:bg-neutral-800 rounded-xl transition"
                    title="Calculadora de discos para este ejercicio"
                  >
                    <Layers className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleRemoveExercise(exItem.id)}
                    className="p-1.5 sm:p-2 text-neutral-400 hover:text-rose-400 hover:bg-neutral-800 rounded-xl transition"
                    title="Eliminar ejercicio"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Objetivo de reps + polea */}
              {(exItem.repsMin || exItem.repsMax || exItem.exercise.equipment === 'polea') && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(exItem.repsMin || exItem.repsMax) && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-neutral-950 border border-neutral-800 text-[11px] font-semibold text-neutral-300">
                      <Target className="w-3.5 h-3.5 text-amber-400" />
                      {formatRepRange(exItem.repsMin, exItem.repsMax)} reps
                    </span>
                  )}
                  {exItem.exercise.equipment === 'polea' && (
                    <CablePicker value={exItem.cableId} onChange={(id) => handleChangeCable(exItem.id, id)} />
                  )}
                </div>
              )}

              {/* Sobrecarga progresiva */}
              {(() => {
                const sug = suggestions[exItem.id];
                if (!sug || exItem.sets.every((s) => s.completed)) return null;
                const applied = appliedSuggestions[exItem.id];
                return (
                  <div
                    className={`flex items-start gap-2.5 p-2.5 rounded-2xl border ${
                      sug.kind === 'increase'
                        ? 'bg-emerald-500/10 border-emerald-500/30'
                        : 'bg-neutral-950 border-neutral-800'
                    }`}
                  >
                    <TrendingUp
                      className={`w-4 h-4 mt-0.5 shrink-0 ${sug.kind === 'increase' ? 'text-emerald-400' : 'text-neutral-400'}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className={`text-xs font-bold ${sug.kind === 'increase' ? 'text-emerald-300' : 'text-neutral-200'}`}>
                        {sug.title}
                      </p>
                      <p className="text-[11px] text-neutral-400 leading-snug">{sug.detail}</p>
                    </div>
                    {sug.kind === 'increase' && (
                      <button
                        type="button"
                        onClick={() => handleApplySuggestion(exItem.id, sug)}
                        disabled={applied}
                        className="shrink-0 self-center px-2.5 py-1.5 rounded-xl bg-emerald-500 text-neutral-950 text-[11px] font-bold active:scale-95 disabled:bg-neutral-800 disabled:text-emerald-400"
                      >
                        {applied ? '✓ Aplicado' : 'Aplicar'}
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* Nota fija de la rutina */}
              {exItem.routineNotes && (
                <p className="text-[11px] text-amber-200/90 bg-amber-400/5 border border-amber-400/15 rounded-xl px-3 py-1.5">
                  📝 {exItem.routineNotes}
                </p>
              )}

              {/* Exercise Note */}
              <input
                type="text"
                placeholder="Nota de hoy (ej. banco en agujero 4)..."
                value={exItem.notes || ''}
                onChange={(e) => {
                  const updated = {
                    ...workout,
                    exercises: workout.exercises.map((eItem) =>
                      eItem.id === exItem.id ? { ...eItem, notes: e.target.value } : eItem
                    ),
                  };
                  updateWorkout(updated);
                }}
                className="w-full text-xs text-neutral-300 placeholder-neutral-600 bg-neutral-950/60 border border-neutral-800/80 rounded-xl px-3 py-1.5 outline-none focus:border-amber-400/50"
              />

              {/* Series (rejilla compacta que cabe en móvil sin desplazar) */}
              <div className="space-y-1">
                {showRirHelp === exItem.id && (
                  <p className="text-[11px] text-neutral-400 bg-neutral-950/70 border border-neutral-800 rounded-lg px-2.5 py-1.5">
                    <b className="text-neutral-200">RIR</b> = repeticiones que te quedaban en la recámara. 0 = al fallo,
                    2 = podías hacer 2 más. Es opcional; si lo apuntas, la sugerencia de peso lo tiene en cuenta.
                  </p>
                )}
                <div className={`${setGridClass} text-[10px] text-neutral-500 font-semibold uppercase tracking-wide px-0.5`}>
                  <span className="text-center">Serie</span>
                  <span className="text-center">Anterior</span>
                  <span className="text-center">Kg</span>
                  <span className="text-center">Reps</span>
                  <button
                    type="button"
                    onClick={() => setShowRirHelp((v) => (v === exItem.id ? null : exItem.id))}
                    className="text-center uppercase underline decoration-dotted underline-offset-2"
                  >
                    RIR
                  </button>
                  <span className="text-center">
                    <Check className="w-3.5 h-3.5 inline" />
                  </span>
                  <span />
                </div>

                {exItem.sets.map((set, setIdx) => {
                  const isComplete = set.completed;
                  const inputClass = `w-full h-9 rounded-xl border text-center font-mono font-bold text-sm outline-none transition ${
                    isComplete
                      ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200'
                      : 'bg-neutral-950 border-neutral-700 focus:border-amber-400 text-white'
                  }`;
                  return (
                    <div
                      key={set.id}
                      className={`${setGridClass} items-center py-1 px-0.5 rounded-xl transition-colors ${
                        isComplete ? 'bg-emerald-950/25' : ''
                      }`}
                    >
                      {/* Número / tipo de serie */}
                      <button
                        onClick={() => {
                          const types: SetType[] = ['normal', 'calentamiento', 'dropset', 'fallo'];
                          const nextType = types[(types.indexOf(set.type) + 1) % types.length];
                          handleUpdateSet(exItem.id, set.id, 'type', nextType);
                        }}
                        className={`w-7 h-7 mx-auto rounded-lg text-xs font-bold flex items-center justify-center transition ${
                          set.type === 'calentamiento'
                            ? 'bg-amber-500/20 text-amber-400'
                            : set.type === 'dropset'
                            ? 'bg-purple-500/20 text-purple-400'
                            : set.type === 'fallo'
                            ? 'bg-rose-500/20 text-rose-400'
                            : 'bg-neutral-800 text-neutral-300'
                        }`}
                        title={`Tipo: ${set.type} (toca para cambiar)`}
                      >
                        {set.type === 'calentamiento'
                          ? 'W'
                          : set.type === 'dropset'
                          ? 'D'
                          : set.type === 'fallo'
                          ? 'F'
                          : setIdx + 1}
                      </button>

                      {/* Anterior (toca para copiar) */}
                      <div className="min-w-0 text-center font-mono text-[11px] tabular-nums">
                        {set.previousWeight !== undefined ? (
                          <button
                            type="button"
                            onClick={() => {
                              handleUpdateSet(exItem.id, set.id, 'weight', set.previousWeight || 0);
                              if (set.previousReps) {
                                handleUpdateSet(exItem.id, set.id, 'reps', set.previousReps);
                              }
                            }}
                            className="max-w-full truncate text-amber-400/90 hover:text-amber-300 font-semibold px-1 py-0.5 rounded hover:bg-neutral-800"
                            title="Toca para usar este peso y repeticiones"
                          >
                            {set.previousWeight}×{set.previousReps}
                          </button>
                        ) : (
                          <span className="text-neutral-600">—</span>
                        )}
                      </div>

                      {/* Peso */}
                      <NumericInput
                        decimal
                        value={set.weight}
                        min={0}
                        max={1000}
                        emptyWhenZero
                        placeholder="0"
                        ariaLabel="Peso en kg"
                        onChange={(v) => handleUpdateSet(exItem.id, set.id, 'weight', v)}
                        className={inputClass}
                      />

                      {/* Reps */}
                      <NumericInput
                        value={set.reps}
                        min={0}
                        max={200}
                        emptyWhenZero
                        placeholder="0"
                        ariaLabel="Repeticiones"
                        onChange={(v) => handleUpdateSet(exItem.id, set.id, 'reps', v)}
                        className={inputClass}
                      />

                      {/* RIR: repeticiones que te quedaban (0 = al fallo) */}
                      <select
                        value={
                          set.rir ?? (typeof set.rpe === 'number' ? Math.max(0, Math.round(10 - set.rpe)) : '')
                        }
                        onChange={(e) =>
                          handleUpdateSet(
                            exItem.id,
                            set.id,
                            'rir',
                            e.target.value === '' ? undefined : parseInt(e.target.value, 10)
                          )
                        }
                        aria-label="Repeticiones en reserva (RIR)"
                        className="w-full h-9 bg-neutral-950 border border-neutral-800 text-neutral-400 text-[11px] rounded-lg px-0 text-center font-mono outline-none appearance-none"
                      >
                        <option value="">-</option>
                        <option value="0">0</option>
                        <option value="1">1</option>
                        <option value="2">2</option>
                        <option value="3">3</option>
                        <option value="4">4</option>
                        <option value="5">5+</option>
                      </select>

                      {/* Completar */}
                      <button
                        onClick={() => handleToggleCompleteSet(exItem.id, set.id)}
                        aria-label="Marcar serie como hecha"
                        className={`w-9 h-9 mx-auto rounded-xl flex items-center justify-center transition active:scale-90 ${
                          isComplete
                            ? 'bg-emerald-500 text-neutral-950 shadow-md shadow-emerald-500/30 font-bold'
                            : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-500 hover:text-white'
                        }`}
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                      </button>

                      {/* Borrar serie */}
                      <button
                        onClick={() => handleRemoveSet(exItem.id, set.id)}
                        className="text-neutral-600 hover:text-rose-400 flex items-center justify-center h-9 rounded transition"
                        title="Eliminar serie"
                        aria-label="Eliminar serie"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Add Set Button */}
              <div className="pt-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleAddSet(exItem.id)}
                    className="px-3.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 active:scale-95 text-neutral-200 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Añadir Serie</span>
                  </button>
                  <button
                    onClick={() => handleAddDropSet(exItem.id)}
                    className="px-2.5 py-1.5 bg-purple-500/15 hover:bg-purple-500/25 active:scale-95 text-purple-300 text-xs font-semibold rounded-xl inline-flex items-center gap-1 transition"
                    title="Añadir drop set: misma serie con menos peso y sin descanso"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Drop</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-neutral-500">
                    {isLinkedWithNext(workout.exercises, exIndex) ? 'Sin descanso' : `Descanso: ${exItem.restSeconds || 90}s`}
                  </span>
                </div>
              </div>
            </div>
            {exIndex < workout.exercises.length - 1 && (
              <div className="flex justify-center -my-1.5">
                <button
                  onClick={() => handleToggleSuperset(exIndex)}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 border transition ${
                    isLinkedWithNext(workout.exercises, exIndex)
                      ? 'bg-violet-500/15 text-violet-300 border-violet-500/40'
                      : 'bg-neutral-950 text-neutral-500 border-neutral-800 hover:text-neutral-300'
                  }`}
                >
                  {isLinkedWithNext(workout.exercises, exIndex) ? (
                    <>
                      <Link2Off className="w-3.5 h-3.5" /> Separar superserie
                    </>
                  ) : (
                    <>
                      <Link2 className="w-3.5 h-3.5" /> Unir en superserie
                    </>
                  )}
                </button>
              </div>
            )}
            </React.Fragment>
          ))
        )}

        {/* Big Add Exercise Button */}
        {workout.exercises.length > 0 && (
          <button
            onClick={() => setIsPickerOpen(true)}
            className="w-full py-4 border-2 border-dashed border-neutral-800 hover:border-amber-400/50 hover:bg-neutral-900/50 rounded-3xl text-sm font-semibold text-neutral-300 hover:text-amber-400 flex items-center justify-center gap-2 transition"
          >
            <Plus className="w-5 h-5" />
            <span>Añadir Otro Ejercicio</span>
          </button>
        )}
      </main>

      {/* Floating Rest Timer Widget if active */}
      {restTimer && (
        <RestTimerPill
          endsAt={restTimer.endsAt}
          totalSeconds={restTimer.total}
          onAdjust={adjustRest}
          onCancel={() => saveRestTimer(null)}
          onFinish={() => saveRestTimer(null)}
        />
      )}

      {/* Aviso de récord en directo */}
      {prToast && (
        <div
          key={prToast.id}
          className="fixed top-20 left-1/2 -translate-x-1/2 z-[60] w-[92vw] max-w-sm animate-in fade-in slide-in-from-top-4 duration-300"
          onClick={() => setPrToast(null)}
        >
          <div className="flex items-center gap-3 p-3.5 bg-gradient-to-r from-amber-400 to-amber-500 text-neutral-950 rounded-2xl shadow-2xl shadow-amber-500/30">
            <div className="w-10 h-10 shrink-0 rounded-xl bg-neutral-950/15 flex items-center justify-center">
              <Trophy className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-wider">🏆 ¡Récord personal!</p>
              <p className="text-sm font-bold truncate">{prToast.exercise}</p>
              <p className="text-xs font-semibold opacity-80">{prToast.text}</p>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Bottom Status Summary */}
      <footer
        className="fixed bottom-0 left-0 right-0 bg-neutral-900/95 border-t border-neutral-800 backdrop-blur-md px-3 sm:px-4 pt-2.5 flex items-center justify-between gap-2 z-20"
        style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))' }}
      >
        <div className="flex items-center gap-3 text-xs font-mono min-w-0">
          <div>
            <span className="text-neutral-500 block text-[10px] uppercase font-sans">Volumen</span>
            <span className="font-bold text-white tabular-nums text-sm">
              {totalVolumeKg.toLocaleString()} <span className="text-neutral-400 text-xs">kg</span>
            </span>
          </div>
          <div className="h-6 w-px bg-neutral-800" />
          <div>
            <span className="text-neutral-500 block text-[10px] uppercase font-sans">Series</span>
            <span className="font-bold text-white tabular-nums text-sm">
              {completedSetsCount} / {workout.exercises.reduce((s, e) => s + e.sets.length, 0)}
            </span>
          </div>
        </div>

        <button
          onClick={handleFinishWorkout}
          disabled={completedSetsCount === 0}
          className={`shrink-0 px-4 py-3 rounded-2xl text-xs font-bold flex items-center gap-1.5 transition shadow-lg ${
            completedSetsCount > 0
              ? 'bg-amber-400 hover:bg-amber-300 text-neutral-950 active:scale-95 shadow-amber-400/20'
              : 'bg-neutral-800 text-neutral-500 cursor-not-allowed'
          }`}
        >
          <Check className="w-4 h-4 stroke-[3]" />
          <span>Finalizar</span>
        </button>
      </footer>

      {/* Exercise Picker Modal */}
      <ExercisePickerModal
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        onSelectExercise={handleAddExercise}
      />

      {/* Plate Calculator Modal */}
      {activePlateCalcWeight !== null && (
        <PlateCalculatorModal
          isOpen={true}
          initialWeight={activePlateCalcWeight}
          onClose={() => {
            setActivePlateCalcWeight(null);
            setActivePlateTargetSet(null);
          }}
          onSelectWeight={(weight) => {
            if (activePlateTargetSet) {
              handleUpdateSet(
                activePlateTargetSet.exId,
                activePlateTargetSet.setId,
                'weight',
                weight
              );
            }
          }}
        />
      )}

      {/* Discard Confirmation Dialog */}
      {showDiscardConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-3xl p-5 space-y-4 text-center">
            <h3 className="text-base font-bold text-white">¿Descartar este entrenamiento?</h3>
            <p className="text-xs text-neutral-400">
              Perderás las series y pesos anotados en esta sesión. Esta acción no se puede deshacer.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                onClick={() => setShowDiscardConfirm(false)}
                className="py-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-medium rounded-xl transition"
              >
                Continuar entrenando
              </button>
              <button
                onClick={handleDiscard}
                className="py-2.5 bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold rounded-xl transition"
              >
                Sí, descartar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Celebration Completion Modal */}
      {completedWorkoutData && (
        <WorkoutCompleteModal
          workout={completedWorkoutData}
          isOpen={true}
          onClose={() => {
            setCompletedWorkoutData(null);
            setWorkout(null);
            onClose();
          }}
        />
      )}

      {/* Live Technique Video Tutorial Modal */}
      {liveVideoExercise && (
        <ExerciseVideoModal
          exercise={liveVideoExercise}
          isOpen={!!liveVideoExercise}
          onClose={() => setLiveVideoExercise(null)}
        />
      )}

      {/* Exercise History Popup */}
      {exerciseHistoryTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-400/10 text-amber-400 flex items-center justify-center">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">{exerciseHistoryTarget.name}</h3>
                  <p className="text-[11px] text-neutral-400">Historial de sesiones y pesos levantados</p>
                </div>
              </div>
              <button
                onClick={() => setExerciseHistoryTarget(null)}
                className="w-8 h-8 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(() => {
              const target = workout.exercises.find((e) => e.exerciseId === exerciseHistoryTarget.id);
              const hist = storage.getExerciseHistory(
                exerciseHistoryTarget.id,
                6,
                target ? cableFilterFor(target.exercise, target.cableId) : undefined
              );
              if (hist.length === 0) {
                return (
                  <div className="py-8 text-center text-xs text-neutral-500">
                    No hay entrenamientos previos registrados para este ejercicio todavía.
                  </div>
                );
              }

              return (
                <div className="space-y-3">
                  {hist.map((session, sI) => (
                    <div key={sI} className="p-3 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-white">
                          {session.workoutTitle}
                          {session.cableName && <span className="text-sky-400 font-normal"> · {session.cableName}</span>}
                        </span>
                        <span className="text-[11px] font-mono text-neutral-400">
                          {new Date(session.date).toLocaleDateString('es-ES', {
                            weekday: 'short',
                            day: 'numeric',
                            month: 'short',
                          })}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {session.sets.map((set, setIdx) => (
                          <div
                            key={setIdx}
                            className="p-1.5 bg-neutral-900 border border-neutral-800 rounded-lg flex items-center justify-between text-[11px] font-mono"
                          >
                            <span className="text-neutral-500">S{setIdx + 1}</span>
                            <span className="font-bold text-amber-400">
                              {set.weight}kg <span className="text-neutral-400 font-normal">×{set.reps}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
