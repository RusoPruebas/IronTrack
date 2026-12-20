import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  X,
  Plus,
  Trash2,
  Check,
  MoreHorizontal,
  Layers,
  ChevronDown,
  Dumbbell,
  Play,
  History,
  Trophy,
  TrendingUp,
  ArrowUpDown,
  Replace,
  StickyNote,
  Timer as TimerIcon,
  Copy,
  GripVertical,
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
import { alternativesFor } from '../../utils/alternatives';
import { PlateCalculatorModal } from './PlateCalculatorModal';
import { RestTimerPill } from './RestTimerPill';
import { WorkoutCompleteModal } from './WorkoutCompleteModal';
import { ExerciseVideoModal } from '../Exercises/ExerciseVideoModal';
import { NumericInput } from '../common/NumericInput';
import { notificationService } from '../../utils/notificationService';
import { CablePicker } from '../common/CablePicker';
import { warmupFor, buildFreshExercise, cableFilterFor } from '../../utils/workoutBuilder';
import { cleanSupersets, isLinkedWithNext, supersetLabels, toggleLinkWithNext } from '../../utils/supersets';
import { weightIncrement } from '../../utils/progression';
import { Link2, Link2Off } from 'lucide-react';
import { Sheet, ListGroup, MenuRow } from '../ui/Sheet';
import { SwipeRow } from '../ui/SwipeRow';
import { moveItem, useDragReorder } from '../../utils/useDragReorder';
import { haptics } from '../../utils/haptics';
import { MUSCLE_LABELS } from '../../utils/stats';
import { formatRepRange, getProgressionSuggestion, ProgressionSuggestion } from '../../utils/progression';

const EQUIPMENT_LABEL: Record<string, string> = {
  barra: 'Barra',
  mancuernas: 'Mancuernas',
  maquina: 'Máquina',
  polea: 'Polea',
  smith: 'Multipower',
  kettlebell: 'Kettlebell',
  peso_corporal: 'Peso corporal',
};

/** Colores de cada tipo de sugerencia: verde subir, azul descarga, naranja bajar o volver */
const SUG_TONE: Record<ProgressionSuggestion['kind'], { bg: string; icon: string; title: string; text: string }> = {
  increase: { bg: '#0F2A20', icon: '#3FB68B', title: '#7BD8B1', text: '#9CCDB6' },
  deload: { bg: '#10203A', icon: '#7FB0FF', title: '#CFE0FF', text: '#AFC4E6' },
  decrease: { bg: '#2A1F0A', icon: '#F5A524', title: '#FFD58F', text: '#D9B97A' },
  comeback: { bg: '#2A1F0A', icon: '#F5A524', title: '#FFD58F', text: '#D9B97A' },
  hold: { bg: 'rgba(38,38,42,0.6)', icon: '#A1A1AA', title: '#E4E4E7', text: '#A1A1AA' },
  reps: { bg: 'rgba(38,38,42,0.6)', icon: '#A1A1AA', title: '#E4E4E7', text: '#A1A1AA' },
};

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
    widgetBridge.syncWidgetDataSoon();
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
    widgetBridge.syncWidgetDataSoon();
  };

  // Sugerencias de sobrecarga progresiva (se calculan solo cuando cambia el ejercicio/polea/rango)
  const suggestionKey = (workout?.exercises || [])
    .map((e) => `${e.id}|${e.cableId || ''}|${e.repsMin || ''}|${e.repsMax || ''}`)
    .join(',');
  const suggestions = useMemo(() => {
    const map: Record<string, ProgressionSuggestion | null> = {};
    (workout?.exercises || []).forEach((e) => {
      const sessions = storage.getRecentSessionsForExercise(e.exerciseId, cableFilterFor(e.exercise, e.cableId), 4);
      map[e.id] = getProgressionSuggestion({
        equipment: e.exercise.equipment,
        sessions,
        repsMin: e.repsMin,
        repsMax: e.repsMax,
        increments: storage.getIncrements(),
      });
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestionKey]);
  const [appliedSuggestions, setAppliedSuggestions] = useState<Record<string, boolean>>({});
  const [showRirHelp, setShowRirHelp] = useState<string | null>(null);
  void showRirHelp;
  void setShowRirHelp;

  // 2.1: hojas y menús
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [setSheet, setSetSheet] = useState<{ exId: string; setId: string } | null>(null);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [swapFor, setSwapFor] = useState<string | null>(null);
  const [altFor, setAltFor] = useState<string | null>(null);
  const [warmDismissed, setWarmDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('irontrack_warmup_skip') === workout?.id;
    } catch {
      return false;
    }
  });
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [restFor, setRestFor] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ exId: string; set: WorkoutSet; index: number; key: number } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 4500);
    return () => clearTimeout(t);
  }, [undo]);
  const reorderExercises = useCallback((from: number, to: number) => {
    setWorkout((prev) => {
      if (!prev) return prev;
      const u = { ...prev, exercises: cleanSupersets(moveItem(prev.exercises, from, to)) };
      storage.saveActiveWorkout(u);
      return u;
    });
  }, []);
  const exDrag = useDragReorder(workout?.exercises.length ?? 0, reorderExercises, { delay: 200 });

  if (!isOpen || !workout) return null;

  const ssLabels = supersetLabels(workout.exercises);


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
          // Si el peso era el que venía de la otra polea (no lo habías tocado), lo cambiamos.
          // Si esta polea no tiene historial, se queda vacío en vez de arrastrar el de la otra.
          const untouched = (s.previousWeight !== undefined && s.weight === s.previousWeight) || s.weight === 0;
          return {
            ...s,
            weight: untouched ? p?.weight ?? 0 : s.weight,
            reps: untouched && p ? p.reps : s.reps,
            previousWeight: p?.weight,
            previousReps: p?.reps,
          };
        });
        return { ...e, cableId, sets, refGym: undefined };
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
    const step = weightIncrement(ex.exercise.equipment, last?.weight || 0, storage.getIncrements());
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
    haptics.success();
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
      ...(workout.gymId || storage.getCurrentGymId() ? { gymId: workout.gymId || storage.getCurrentGymId()! } : {}),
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

  // ---- 2.1: acciones nuevas ----
  const totalSetsCount = workout.exercises.reduce((s, e) => s + e.sets.length, 0);
  const doneExercises = workout.exercises.filter((e) => e.sets.length > 0 && e.sets.every((s) => s.completed)).length;

  // Borrar serie con opción de deshacer
  const removeSetWithUndo = (exId: string, setId: string) => {
    const ex = workout.exercises.find((e) => e.id === exId);
    const index = ex?.sets.findIndex((s) => s.id === setId) ?? -1;
    if (!ex || index < 0) return;
    setUndo({ exId, set: ex.sets[index], index, key: Date.now() });
    handleRemoveSet(exId, setId);
  };

  const handleUndo = () => {
    if (!undo) return;
    updateWorkout({
      ...workout,
      exercises: workout.exercises.map((e) => {
        if (e.id !== undo.exId) return e;
        const sets = [...e.sets];
        sets.splice(Math.min(undo.index, sets.length), 0, undo.set);
        return { ...e, sets };
      }),
    });
    setUndo(null);
  };

  // Copiar una serie justo debajo (sin marcar)
  const duplicateSet = (exId: string, setId: string) => {
    updateWorkout({
      ...workout,
      exercises: workout.exercises.map((e) => {
        if (e.id !== exId) return e;
        const i = e.sets.findIndex((s) => s.id === setId);
        if (i < 0) return e;
        const copy: WorkoutSet = { ...e.sets[i], id: `s_${Date.now()}_c${i}`, completed: false };
        const sets = [...e.sets];
        sets.splice(i + 1, 0, copy);
        return { ...e, sets };
      }),
    });
    haptics.tap();
  };

  const updateExercise = (exId: string, patch: Partial<WorkoutExercise>) =>
    updateWorkout({ ...workout, exercises: workout.exercises.map((e) => (e.id === exId ? { ...e, ...patch } : e)) });

  // Rutina de la que viene este entreno (para fijar notas en ella)
  const sourceRoutine = workout.routineSourceId ? storage.getRoutines().find((r) => r.id === workout.routineSourceId) : undefined;
  const canPin = (exItem: WorkoutExercise) => !!sourceRoutine?.exercises.some((e) => e.exerciseId === exItem.exerciseId);

  /** Guarda una nota como nota fija del ejercicio en la rutina */
  const pinNote = (exItem: WorkoutExercise, note: string) => {
    const text = note.trim().slice(0, 200);
    if (!sourceRoutine || !text) return;
    let done = false;
    const exercises = sourceRoutine.exercises.map((e) => {
      if (done || e.exerciseId !== exItem.exerciseId) return e;
      done = true;
      return { ...e, notes: text };
    });
    storage.saveRoutine({ ...sourceRoutine, exercises });
    updateWorkout({
      ...workout,
      exercises: workout.exercises.map((e) =>
        e.exerciseId === exItem.exerciseId ? { ...e, routineNotes: text, lastNote: undefined, notes: e.id === exItem.id && e.notes?.trim() === text ? '' : e.notes } : e
      ),
    });
    haptics.success();
  };

  // Cambiar un ejercicio por otro (mismo hueco, misma superserie)
  const handleSwapExercise = (exId: string, exercise: Exercise) => {
    const list: WorkoutExercise[] = [];
    workout.exercises.forEach((e) => {
      if (e.id !== exId) return list.push(e);
      const fresh = buildFreshExercise(exercise);
      const done = e.sets.filter((st) => st.completed);
      const left = e.sets.length - done.length;
      if (done.length > 0) {
        // Lo ya hecho se queda con el ejercicio de antes; el nuevo, con las series que faltaban
        list.push({ ...e, sets: done });
        if (left > 0) list.push({ ...fresh, sets: fresh.sets.slice(0, left).concat(fresh.sets.length < left ? Array.from({ length: left - fresh.sets.length }, (_, i) => ({ ...fresh.sets[fresh.sets.length - 1], id: `${fresh.sets[0].id}_x${i}` })) : []), supersetId: e.supersetId, restSeconds: e.restSeconds ?? fresh.restSeconds });
      } else {
        list.push({ ...fresh, id: e.id, supersetId: e.supersetId, restSeconds: e.restSeconds ?? fresh.restSeconds });
      }
    });
    updateWorkout({ ...workout, exercises: list });
  };

  // Calentamiento sugerido: el primer ejercicio con peso de verdad, si no lleva calentamiento y aún no has empezado
  const WARM_MIN: Record<string, number> = { barra: 40, smith: 40, maquina: 40, mancuernas: 16 };
  const warmTarget = (() => {
    if (warmDismissed || workout.exercises.some((e) => e.sets.some((st) => st.completed))) return null;
    for (const e of workout.exercises) {
      const min = WARM_MIN[e.exercise.equipment];
      if (!min) continue;
      if (e.sets.some((st) => st.type === 'calentamiento')) return null;
      const work = Math.max(0, ...e.sets.map((st) => st.weight || 0));
      if (work < min) continue;
      const sets = warmupFor(e.exercise, work);
      return sets.length ? { ex: e, sets } : null;
    }
    return null;
  })();
  const dismissWarm = () => {
    setWarmDismissed(true);
    try {
      localStorage.setItem('irontrack_warmup_skip', workout.id);
    } catch {
      /* nada */
    }
  };
  const addWarmup = () => {
    if (!warmTarget) return;
    const extra: WorkoutSet[] = warmTarget.sets.map((w, i) => ({
      id: `s_warm_${Date.now().toString(36)}_${i}`,
      type: 'calentamiento',
      weight: w.weight,
      reps: w.reps,
      completed: false,
    }));
    updateWorkout({
      ...workout,
      exercises: workout.exercises.map((e) => (e.id === warmTarget.ex.id ? { ...e, sets: [...extra, ...e.sets] } : e)),
    });
    haptics.success();
  };

  const menuEx = workout.exercises.find((e) => e.id === menuFor) || null;
  const menuIndex = menuEx ? workout.exercises.indexOf(menuEx) : -1;
  const sheetEx = setSheet ? workout.exercises.find((e) => e.id === setSheet.exId) : undefined;
  const sheetSet = sheetEx?.sets.find((s) => s.id === setSheet?.setId);
  const sheetSetIdx = sheetEx && sheetSet ? sheetEx.sets.indexOf(sheetSet) : -1;
  const noteEx = workout.exercises.find((e) => e.id === noteFor);
  const restEx = workout.exercises.find((e) => e.id === restFor);

  const rirOf = (s: WorkoutSet) => s.rir ?? (typeof s.rpe === 'number' ? Math.max(0, Math.round(10 - s.rpe)) : undefined);
  const fmtRest = (sec?: number) => {
    const v = sec ?? 90;
    return v >= 60 ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}` : `${v} s`;
  };

  const SET_TYPES: { id: SetType; label: string; short: string; cls: string }[] = [
    { id: 'normal', label: 'Normal', short: '', cls: 'bg-neutral-800 text-neutral-300' },
    { id: 'calentamiento', label: 'Calentamiento', short: 'C', cls: 'bg-amber-950 text-amber-300' },
    { id: 'dropset', label: 'Drop set', short: 'D', cls: 'bg-[#221A33] text-[#B8A4F5]' },
    { id: 'fallo', label: 'Al fallo', short: 'F', cls: 'bg-[#3A1416] text-[#F27A73]' },
  ];
  const typeInfo = (t: SetType) => SET_TYPES.find((x) => x.id === t) || SET_TYPES[0];

  // Columnas: serie | anterior | kg | reps | ✓
  const gridCls = 'grid grid-cols-[2.25rem_minmax(0,1fr)_4.5rem_4rem_2.75rem] gap-2 items-center';

  return (
    <div className="fixed inset-0 z-40 bg-neutral-950 flex flex-col overflow-hidden animate-screen">
      {/* Cabecera */}
      <header className="shrink-0 bg-neutral-950 relative z-10" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="flex items-center gap-2 px-3 h-14 max-w-2xl mx-auto">
          <button
            onClick={onClose}
            aria-label="Minimizar entreno"
            title="Minimizar (el entreno sigue activo)"
            className="w-10 h-10 shrink-0 rounded-xl text-neutral-300 flex items-center justify-center active:bg-neutral-900"
          >
            <ChevronDown className="w-6 h-6" />
          </button>
          <div className="flex-1 min-w-0 text-center">
            <input
              type="text"
              value={workout.title}
              onChange={(e) => updateWorkout({ ...workout, title: e.target.value })}
              aria-label="Nombre del entreno"
              className="w-full text-center text-[15px] font-semibold text-white bg-transparent outline-none truncate"
            />
            <p className="text-xs text-neutral-400">
              <span className="font-mono text-amber-400 text-[13px] font-semibold">{formatElapsed(elapsedSeconds)}</span>
              {workout.exercises.length > 0 && ` · ${doneExercises} de ${workout.exercises.length} ejercicios`}
            </p>
          </div>
          <button
            onClick={handleFinishWorkout}
            disabled={completedSetsCount === 0}
            className="shrink-0 h-9 px-3.5 rounded-[10px] bg-amber-400 text-neutral-950 text-sm font-bold disabled:bg-neutral-800 disabled:text-neutral-500"
          >
            Finalizar
          </button>
        </div>
        <div className="h-[3px] bg-neutral-900">
          <div
            className="h-full bg-amber-400 transition-[width] duration-300"
            style={{ width: totalSetsCount ? `${(completedSetsCount / totalSetsCount) * 100}%` : '0%' }}
          />
        </div>
      </header>

      {/* Ejercicios */}
      <main className="flex-1 overflow-y-auto overscroll-contain">
        <div
          className="max-w-2xl mx-auto px-3 pt-3 space-y-3"
          style={{ paddingBottom: restTimer ? '7.5rem' : 'calc(2rem + env(safe-area-inset-bottom))' }}
        >
          {workout.exercises.length === 0 ? (
            <div className="flex flex-col items-center text-center gap-3 px-6 py-16">
              <span className="w-14 h-14 rounded-2xl bg-neutral-900 text-neutral-400 flex items-center justify-center">
                <Dumbbell className="w-7 h-7" />
              </span>
              <p className="text-[17px] font-semibold text-white">Entreno libre</p>
              <p className="text-sm text-neutral-400 max-w-xs">Añade los ejercicios según los vayas haciendo.</p>
              <button
                onClick={() => setIsPickerOpen(true)}
                className="mt-2 h-12 px-6 rounded-[14px] bg-amber-400 text-neutral-950 text-[15px] font-bold flex items-center gap-2"
              >
                <Plus className="w-5 h-5" />
                Añadir ejercicio
              </button>
            </div>
          ) : (
            workout.exercises.map((exItem, exIndex) => {
              const ss = exItem.supersetId ? ssLabels[exItem.supersetId] : undefined;
              const linkedPrev = exIndex > 0 && isLinkedWithNext(workout.exercises, exIndex - 1);
              const linkedNext = isLinkedWithNext(workout.exercises, exIndex);
              const sug = suggestions[exItem.id];
              const applied = appliedSuggestions[exItem.id];
              const allDone = exItem.sets.length > 0 && exItem.sets.every((s) => s.completed);
              let normalN = 0;
              return (
                <section
                  key={exItem.id}
                  className={`relative bg-neutral-900 rounded-2xl pt-3.5 pb-3 px-3 space-y-3 ${linkedPrev ? '-mt-1.5 rounded-t-md' : ''} ${
                    linkedNext ? 'rounded-b-md' : ''
                  }`}
                >
                  {ss && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-0 w-[3px] bg-amber-400 ${linkedPrev ? 'top-0' : 'top-4'} ${linkedNext ? 'bottom-0' : 'bottom-4'}`}
                    />
                  )}

                  {/* Cabecera del ejercicio */}
                  <div className="flex items-start gap-2 pl-1">
                    <button
                      type="button"
                      onClick={() => setLiveVideoExercise(exItem.exercise)}
                      className="flex-1 min-w-0 text-left"
                    >
                      {ss && (
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-amber-400 mb-0.5">
                          Superserie {ss} · sin descanso entre ejercicios
                        </span>
                      )}
                      <span className={`block text-[17px] leading-6 font-semibold ${allDone ? 'text-neutral-400' : 'text-white'}`}>
                        {exItem.exercise.name}
                      </span>
                      <span className="block text-[13px] text-neutral-500">
                        {MUSCLE_LABELS[exItem.exercise.category] || exItem.exercise.category}
                        {(exItem.repsMin || exItem.repsMax) && ` · objetivo ${formatRepRange(exItem.repsMin, exItem.repsMax)} reps`}
                      </span>
                    </button>
                    <button
                      onClick={() => setMenuFor(exItem.id)}
                      aria-label={`Opciones de ${exItem.exercise.name}`}
                      className="w-10 h-10 -mr-1 -mt-1 shrink-0 rounded-xl text-neutral-400 flex items-center justify-center active:bg-neutral-800"
                    >
                      <MoreHorizontal className="w-5 h-5" />
                    </button>
                  </div>

                  {exItem.refGym && !exItem.sets.some((st) => st.completed) && (
                    <p className="pl-1 text-xs leading-[18px] text-[#E8C47A]">
                      Primera vez aquí: pesos de <b>{exItem.refGym}</b> como referencia. Ajústalos a estas máquinas.
                    </p>
                  )}

                  {/* Polea y descanso */}
                  <div className="flex flex-wrap items-center gap-1.5 pl-1">
                    {exItem.exercise.equipment === 'polea' && (
                      <CablePicker
                        value={exItem.cableId}
                        onChange={(id) => handleChangeCable(exItem.id, id)}
                        className={`inline-flex max-w-full items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-medium ${
                          exItem.cableId ? 'bg-[#0F2233] text-[#8FB4FF]' : 'border border-dashed border-neutral-600 text-neutral-400'
                        }`}
                      />
                    )}
                    <button
                      onClick={() => setRestFor(exItem.id)}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-neutral-800 text-xs text-neutral-300"
                    >
                      <TimerIcon className="w-3.5 h-3.5" />
                      {linkedNext ? 'Sin descanso' : fmtRest(exItem.restSeconds)}
                    </button>
                  </div>

                  {warmTarget?.ex.id === exItem.id && (
                    <div className="px-3 py-2.5 rounded-xl bg-[#2A1F0A] space-y-2">
                      <p className="text-[13px] leading-[18px] text-[#FFD58F]">
                        <b>¿Calientas antes?</b> {warmTarget.sets.map((w) => `${String(w.weight).replace('.', ',')} × ${w.reps}`).join(' · ')}
                      </p>
                      <div className="flex gap-2">
                        <button onClick={addWarmup} className="h-8 px-3 rounded-lg bg-amber-400 text-neutral-950 text-xs font-bold">
                          Añadir {warmTarget.sets.length === 1 ? 'serie' : `${warmTarget.sets.length} series`}
                        </button>
                        <button onClick={dismissWarm} className="h-8 px-3 rounded-lg text-[#D9B97A] text-xs font-semibold">
                          No, gracias
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Sugerencia: se aplica tocándola */}
                  {sug && !allDone && (() => {
                    const tone = SUG_TONE[sug.kind];
                    const canApply = sug.weight !== undefined;
                    return (
                      <button
                        type="button"
                        disabled={!canApply || applied}
                        onClick={() => {
                          handleApplySuggestion(exItem.id, sug);
                          haptics.tap();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left"
                        style={{ backgroundColor: tone.bg }}
                      >
                        <TrendingUp className="w-4 h-4 shrink-0" style={{ color: tone.icon, transform: sug.kind === 'deload' || sug.kind === 'decrease' || sug.kind === 'comeback' ? 'scaleY(-1)' : undefined }} />
                        <span className="flex-1 min-w-0">
                          <span className="block text-[13px] font-semibold" style={{ color: tone.title }}>
                            {sug.title}
                          </span>
                          <span className="block text-xs leading-4" style={{ color: tone.text }}>{sug.detail}</span>
                        </span>
                        {canApply && (
                          <span className="shrink-0 text-xs font-bold" style={{ color: tone.icon }}>{applied ? 'Aplicado ✓' : 'Aplicar'}</span>
                        )}
                      </button>
                    );
                  })()}

                  {(exItem.routineNotes || exItem.notes || exItem.lastNote) && (
                    <div className="pl-1 space-y-0.5">
                      {exItem.routineNotes && <p className="text-[13px] italic text-neutral-400">{exItem.routineNotes}</p>}
                      {exItem.lastNote && !exItem.notes && (
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[13px] leading-[19px] text-neutral-400">
                            <span className="font-semibold text-neutral-300">Nota de la última vez:</span> <i>{exItem.lastNote}</i>
                          </p>
                          {canPin(exItem) && (
                            <button
                              onClick={() => pinNote(exItem, exItem.lastNote!)}
                              aria-label="Fijar esta nota en la rutina"
                              className="shrink-0 h-7 px-2.5 rounded-lg bg-neutral-800 text-white text-xs font-semibold active:bg-neutral-700"
                            >
                              Fijar
                            </button>
                          )}
                        </div>
                      )}
                      {exItem.notes && (
                        <button onClick={() => setNoteFor(exItem.id)} className="block text-left text-[13px] italic text-amber-300/90">
                          Hoy: {exItem.notes}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Series */}
                  <div className="space-y-1">
                    <div className={`${gridCls} px-1 text-[11px] font-semibold uppercase tracking-wider text-neutral-500`}>
                      <span className="text-center">Serie</span>
                      <span>Anterior</span>
                      <span className="text-center">Kg</span>
                      <span className="text-center">Reps</span>
                      <span />
                    </div>
                    {exItem.sets.map((set) => {
                      const t = typeInfo(set.type);
                      if (set.type !== 'calentamiento') normalN++;
                      const label = t.short || String(normalN);
                      const done = set.completed;
                      const rir = rirOf(set);
                      const inputCls = `w-full h-10 rounded-[10px] text-center font-mono text-[17px] font-semibold outline-none border ${
                        done
                          ? 'bg-transparent border-transparent text-[#7BD8B1]'
                          : 'bg-neutral-800 border-transparent focus:border-amber-400 text-white'
                      }`;
                      return (
                        <SwipeRow
                          key={set.id}
                          onSwipeLeft={() => removeSetWithUndo(exItem.id, set.id)}
                          onSwipeRight={() => duplicateSet(exItem.id, set.id)}
                        >
                          <div className={`${gridCls} px-1 py-1 ${done ? 'bg-[#0F2A20]/60' : ''}`}>
                            <button
                              type="button"
                              onClick={() => setSetSheet({ exId: exItem.id, setId: set.id })}
                              aria-label={`Opciones de la serie ${label}`}
                              className={`w-8 h-8 mx-auto rounded-lg font-mono text-[15px] font-semibold flex items-center justify-center ${t.cls}`}
                            >
                              {label}
                            </button>
                            <button
                              type="button"
                              disabled={set.previousWeight === undefined || done}
                              onClick={() => {
                                handleUpdateSet(exItem.id, set.id, 'weight', set.previousWeight || 0);
                                if (set.previousReps) handleUpdateSet(exItem.id, set.id, 'reps', set.previousReps);
                              }}
                              className="min-w-0 text-left font-mono text-[15px] text-neutral-500 truncate"
                              title="Toca para copiar"
                            >
                              {set.previousWeight !== undefined ? `${set.previousWeight} × ${set.previousReps ?? '–'}` : '—'}
                            </button>
                            <NumericInput
                              decimal
                              value={set.weight}
                              min={0}
                              max={1000}
                              emptyWhenZero
                              placeholder="0"
                              ariaLabel="Peso en kg"
                              onChange={(v) => handleUpdateSet(exItem.id, set.id, 'weight', v)}
                              className={inputCls}
                            />
                            <div className="relative">
                              <NumericInput
                                value={set.reps}
                                min={0}
                                max={200}
                                emptyWhenZero
                                placeholder="0"
                                ariaLabel="Repeticiones"
                                onChange={(v) => handleUpdateSet(exItem.id, set.id, 'reps', v)}
                                className={inputCls}
                              />
                              {rir !== undefined && (
                                <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1 rounded bg-neutral-700 text-[9px] font-bold leading-[13px] text-neutral-200 whitespace-nowrap pointer-events-none">
                                  RIR {rir >= 5 ? '5+' : rir}
                                </span>
                              )}
                            </div>
                            <button
                              onClick={() => {
                                haptics.tap();
                                handleToggleCompleteSet(exItem.id, set.id);
                              }}
                              aria-label={done ? 'Desmarcar serie' : 'Marcar serie como hecha'}
                              aria-pressed={done}
                              className={`w-10 h-10 mx-auto rounded-[10px] flex items-center justify-center transition active:scale-90 ${
                                done ? 'bg-[#3FB68B] text-neutral-950' : 'bg-neutral-800 text-neutral-500'
                              }`}
                            >
                              <Check className="w-5 h-5" strokeWidth={3} />
                            </button>
                          </div>
                        </SwipeRow>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-[1fr_auto] gap-2">
                    <button
                      onClick={() => handleAddSet(exItem.id)}
                      className="h-10 rounded-[10px] bg-neutral-800 text-neutral-200 text-sm font-semibold flex items-center justify-center gap-1.5 active:bg-neutral-700"
                    >
                      <Plus className="w-4 h-4" />
                      Añadir serie
                    </button>
                    <button
                      onClick={() => handleAddDropSet(exItem.id)}
                      title="Misma serie con ~20 % menos de peso y sin descanso"
                      className="h-10 px-3.5 rounded-[10px] bg-[#221A33] text-[#B8A4F5] text-sm font-semibold active:opacity-80"
                    >
                      Drop set
                    </button>
                  </div>
                </section>
              );
            })
          )}

          {workout.exercises.length > 0 && (
            <button
              onClick={() => setIsPickerOpen(true)}
              className="w-full h-[52px] rounded-2xl border border-dashed border-neutral-700 text-neutral-300 text-[15px] font-semibold flex items-center justify-center gap-2 active:bg-neutral-900"
            >
              <Plus className="w-5 h-5" />
              Añadir ejercicio
            </button>
          )}

          <div className="flex items-center justify-center gap-4 pt-2 text-xs text-neutral-500">
            <span>
              Volumen <span className="font-mono text-neutral-300">{totalVolumeKg.toLocaleString('es-ES')}</span> kg
            </span>
            <span>
              Series <span className="font-mono text-neutral-300">{completedSetsCount}/{totalSetsCount}</span>
            </span>
          </div>
          {workout.exercises.some((e) => e.sets.length > 0) && (
            <p className="text-center text-[11px] text-neutral-600">Desliza una serie: ← borrar · copiar →</p>
          )}
          <button
            onClick={() => setShowDiscardConfirm(true)}
            className="w-full h-11 text-sm font-semibold text-[#F27A73]"
          >
            Descartar entreno
          </button>
        </div>
      </main>

      {restTimer && (
        <RestTimerPill
          endsAt={restTimer.endsAt}
          totalSeconds={restTimer.total}
          onAdjust={adjustRest}
          onCancel={() => saveRestTimer(null)}
          onFinish={() => saveRestTimer(null)}
        />
      )}

      {/* Deshacer borrado */}
      {undo && (
        <div
          key={undo.key}
          className="fixed left-3 right-3 z-[55] max-w-lg mx-auto animate-sheet"
          style={{ bottom: restTimer ? 'calc(6rem + env(safe-area-inset-bottom))' : 'calc(1rem + env(safe-area-inset-bottom))' }}
        >
          <div className="h-12 pl-4 pr-1.5 rounded-xl bg-neutral-100 text-neutral-950 flex items-center justify-between shadow-2xl">
            <span className="text-sm font-medium">Serie borrada</span>
            <button onClick={handleUndo} className="h-9 px-3 rounded-lg text-sm font-bold text-amber-800">
              Deshacer
            </button>
          </div>
        </div>
      )}

      {/* Récord en directo */}
      {prToast && (
        <div
          key={prToast.id}
          className="fixed left-1/2 -translate-x-1/2 z-[60] w-[92vw] max-w-sm animate-pop"
          style={{ top: 'calc(4.5rem + env(safe-area-inset-top))' }}
          onClick={() => setPrToast(null)}
        >
          <div className="flex items-center gap-3 p-3.5 bg-amber-950 border border-amber-800 rounded-2xl shadow-2xl">
            <span className="w-11 h-11 shrink-0 rounded-xl bg-amber-400 text-neutral-950 flex items-center justify-center">
              <Trophy className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">Nuevo récord</p>
              <p className="text-[15px] font-semibold text-white truncate">{prToast.exercise}</p>
              <p className="text-[13px] text-amber-300">{prToast.text}</p>
            </div>
          </div>
        </div>
      )}

      {/* Menú ⋯ del ejercicio */}
      <Sheet open={!!menuEx} onClose={() => setMenuFor(null)} title={menuEx?.exercise.name}>
        {menuEx && (
          <div className="space-y-3">
            <ListGroup className="bg-neutral-800/60">
              {workout.exercises.length > 1 && (
                <MenuRow
                  icon={<ArrowUpDown className="w-5 h-5" />}
                  label="Reordenar ejercicios"
                  onClick={() => {
                    setMenuFor(null);
                    setReorderOpen(true);
                  }}
                />
              )}
              {menuIndex < workout.exercises.length - 1 && (
                <MenuRow
                  icon={linkedOrNot(menuIndex) ? <Link2Off className="w-5 h-5" /> : <Link2 className="w-5 h-5" />}
                  label={linkedOrNot(menuIndex) ? 'Separar de la superserie' : 'Unir en superserie con el siguiente'}
                  onClick={() => {
                    handleToggleSuperset(menuIndex);
                    setMenuFor(null);
                  }}
                />
              )}
              <MenuRow
                icon={<Replace className="w-5 h-5" />}
                label="Cambiar por otro"
                onClick={() => {
                  setAltFor(menuEx.id);
                  setMenuFor(null);
                }}
              />
            </ListGroup>
            <ListGroup className="bg-neutral-800/60">
              <MenuRow
                icon={<History className="w-5 h-5" />}
                label="Historial"
                onClick={() => {
                  setExerciseHistoryTarget(menuEx.exercise);
                  setMenuFor(null);
                }}
              />
              <MenuRow
                icon={<Play className="w-5 h-5" />}
                label="Técnica y vídeo"
                onClick={() => {
                  setLiveVideoExercise(menuEx.exercise);
                  setMenuFor(null);
                }}
              />
              <MenuRow
                icon={<Layers className="w-5 h-5" />}
                label="Calculadora de discos"
                onClick={() => {
                  const target = menuEx.sets.find((s) => !s.completed) || menuEx.sets[0];
                  setActivePlateCalcWeight(target?.weight || 60);
                  setActivePlateTargetSet({ exId: menuEx.id, setId: target?.id || '' });
                  setMenuFor(null);
                }}
              />
              <MenuRow
                icon={<StickyNote className="w-5 h-5" />}
                label="Nota de hoy"
                value={menuEx.notes ? 'Editar' : undefined}
                onClick={() => {
                  setNoteFor(menuEx.id);
                  setMenuFor(null);
                }}
              />
              <MenuRow
                icon={<TimerIcon className="w-5 h-5" />}
                label="Descanso"
                value={fmtRest(menuEx.restSeconds)}
                onClick={() => {
                  setRestFor(menuEx.id);
                  setMenuFor(null);
                }}
              />
            </ListGroup>
            <ListGroup className="bg-neutral-800/60">
              <MenuRow
                icon={<Trash2 className="w-5 h-5" />}
                label="Quitar del entreno"
                danger
                onClick={() => {
                  handleRemoveExercise(menuEx.id);
                  setMenuFor(null);
                }}
              />
            </ListGroup>
          </div>
        )}
      </Sheet>

      {/* Opciones de serie */}
      <Sheet
        open={!!sheetSet}
        onClose={() => setSetSheet(null)}
        title={sheetSet ? `Serie ${sheetSetIdx + 1}` : ''}
        subtitle={sheetEx?.exercise.name}
      >
        {sheetEx && sheetSet && (
          <div className="space-y-5">
            <div className="space-y-2">
              <p className="section-label">Tipo de serie</p>
              <div className="grid grid-cols-2 gap-2">
                {SET_TYPES.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      handleUpdateSet(sheetEx.id, sheetSet.id, 'type', t.id);
                      haptics.tap();
                    }}
                    aria-pressed={sheetSet.type === t.id}
                    className={`h-12 rounded-xl px-3 flex items-center gap-2.5 text-sm text-left border ${
                      sheetSet.type === t.id ? 'border-amber-400 bg-neutral-800 text-white font-semibold' : 'border-neutral-800 text-neutral-300'
                    }`}
                  >
                    <span className={`w-7 h-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center ${t.cls}`}>
                      {t.short || 'N'}
                    </span>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <p className="section-label">RIR · reps en reserva</p>
                <span className="text-xs text-neutral-500">0 = al fallo</span>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {[undefined, 0, 1, 2, 3, 4, 5].map((v) => {
                  const cur = rirOf(sheetSet);
                  const on = v === undefined ? cur === undefined : cur === v || (v === 5 && (cur ?? 0) >= 5);
                  return (
                    <button
                      key={String(v)}
                      onClick={() => {
                        handleUpdateSet(sheetEx.id, sheetSet.id, 'rir', v);
                        haptics.tap();
                      }}
                      aria-pressed={on}
                      className={`h-11 rounded-[10px] font-mono text-[15px] font-semibold ${
                        on ? 'bg-amber-400 text-neutral-950' : 'bg-neutral-800 text-neutral-300'
                      }`}
                    >
                      {v === undefined ? '–' : v === 5 ? '5+' : v}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs leading-[18px] text-neutral-500">
                Cuántas repeticiones más podías hacer. Es opcional; si lo apuntas, la sugerencia de peso lo tiene en cuenta.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  duplicateSet(sheetEx.id, sheetSet.id);
                  setSetSheet(null);
                }}
                className="h-12 rounded-xl bg-neutral-800 text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <Copy className="w-4 h-4" />
                Copiar serie
              </button>
              <button
                onClick={() => {
                  removeSetWithUndo(sheetEx.id, sheetSet.id);
                  setSetSheet(null);
                }}
                className="h-12 rounded-xl bg-[#3A1416] text-[#F27A73] text-sm font-semibold flex items-center justify-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                Borrar serie
              </button>
            </div>
          </div>
        )}
      </Sheet>

      {/* Reordenar ejercicios */}
      <Sheet
        open={reorderOpen}
        onClose={() => setReorderOpen(false)}
        title="Reordenar ejercicios"
        subtitle="Mantén pulsado y arrastra"
      >
        <div className="space-y-1.5">
          {workout.exercises.map((e, i) => {
            const b = exDrag.bind(i);
            return (
              <div
                key={e.id}
                ref={b.ref}
                onPointerDown={b.onPointerDown}
                onContextMenu={b.onContextMenu}
                style={b.style}
                className="h-14 px-3 rounded-xl bg-neutral-800 flex items-center gap-3"
              >
                <GripVertical className="w-5 h-5 text-neutral-500 shrink-0" />
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-medium text-white truncate">{e.exercise.name}</span>
                  <span className="block text-xs text-neutral-500">
                    {e.sets.length} series{e.supersetId && ssLabels[e.supersetId] ? ` · Superserie ${ssLabels[e.supersetId]}` : ''}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
        <button onClick={() => setReorderOpen(false)} className="w-full h-12 rounded-[14px] bg-amber-400 text-neutral-950 font-bold">
          Listo
        </button>
      </Sheet>

      {/* Cambiar por otro (máquina ocupada) */}
      {(() => {
        const altEx = workout.exercises.find((e) => e.id === altFor);
        const alts = altEx
          ? alternativesFor(
              altEx.exercise,
              storage.getExercises(),
              storage.getWorkoutHistory(),
              workout.exercises.map((e) => e.exerciseId)
            )
          : [];
        return (
          <Sheet open={!!altEx} onClose={() => setAltFor(null)} title="Cambiar por otro" subtitle={altEx ? `Para ${altEx.exercise.name.toLowerCase()} si está ocupado` : ''}>
            <div className="space-y-3">
              {alts.length > 0 ? (
                <div className="bg-neutral-800/50 rounded-2xl divide-y divide-neutral-800 overflow-hidden">
                  {alts.map((o) => {
                    const prev = storage.getPreviousSetsForExercise(o.id);
                    const top = prev.length ? prev.reduce((m, x) => (x.weight > m.weight ? x : m)) : null;
                    return (
                      <button
                        key={o.id}
                        onClick={() => {
                          handleSwapExercise(altEx!.id, o);
                          setAltFor(null);
                          haptics.tap();
                        }}
                        className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-neutral-800"
                      >
                        <span className="flex-1 min-w-0">
                          <span className="block text-[15px] font-semibold text-white truncate">{o.name}</span>
                          <span className="block text-xs text-neutral-400">
                            {EQUIPMENT_LABEL[o.equipment] || o.equipment}
                            {top ? ` · última vez ${top.weight > 0 ? `${String(top.weight).replace('.', ',')} kg × ${top.reps}` : `${top.reps} reps`}` : ' · nuevo para ti'}
                          </span>
                        </span>
                        <Replace className="w-4 h-4 text-neutral-500 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-neutral-400">No hay otros ejercicios de este músculo en tu lista.</p>
              )}
              <button
                onClick={() => {
                  setSwapFor(altFor);
                  setAltFor(null);
                }}
                className="w-full h-12 rounded-[14px] bg-neutral-800 text-white text-[15px] font-semibold"
              >
                Buscar otro ejercicio
              </button>
              {altEx?.sets.some((st) => st.completed) && (
                <p className="text-xs leading-[18px] text-neutral-500">Las series que ya has hecho se quedan guardadas con el ejercicio de antes.</p>
              )}
            </div>
          </Sheet>
        );
      })()}

      {/* Nota de hoy */}
      <Sheet open={!!noteEx} onClose={() => setNoteFor(null)} title="Nota de hoy" subtitle={noteEx?.exercise.name}>
        {noteEx && (
          <div className="space-y-3">
            <textarea
              autoFocus
              rows={3}
              value={noteEx.notes || ''}
              onChange={(e) => updateExercise(noteEx.id, { notes: e.target.value.slice(0, 200) })}
              placeholder="Ej. banco en el agujero 4, agarre más cerrado…"
              className="w-full bg-neutral-950 border border-neutral-700 focus:border-amber-400 rounded-xl p-3 text-[15px] text-white placeholder-neutral-500 outline-none resize-none"
            />
            <button onClick={() => setNoteFor(null)} className="w-full h-12 rounded-[14px] bg-amber-400 text-neutral-950 font-bold">
              Guardar
            </button>
            {canPin(noteEx) && !!noteEx.notes?.trim() && noteEx.notes.trim() !== noteEx.routineNotes?.trim() && (
              <button
                onClick={() => {
                  pinNote(noteEx, noteEx.notes || '');
                  setNoteFor(null);
                }}
                className="w-full h-11 rounded-[14px] bg-neutral-800 text-white text-[15px] font-semibold"
              >
                Fijar en la rutina (saldrá siempre)
              </button>
            )}
          </div>
        )}
      </Sheet>

      {/* Descanso */}
      <Sheet open={!!restEx} onClose={() => setRestFor(null)} title="Descanso" subtitle={restEx?.exercise.name}>
        {restEx && (
          <div className="grid grid-cols-4 gap-2">
            {[30, 45, 60, 90, 120, 150, 180, 240].map((v) => (
              <button
                key={v}
                onClick={() => {
                  updateExercise(restEx.id, { restSeconds: v });
                  setRestFor(null);
                }}
                className={`h-12 rounded-xl font-mono text-[15px] font-semibold ${
                  (restEx.restSeconds ?? 90) === v ? 'bg-amber-400 text-neutral-950' : 'bg-neutral-800 text-neutral-200'
                }`}
              >
                {fmtRest(v)}
              </button>
            ))}
          </div>
        )}
      </Sheet>

      {/* Descartar */}
      <Sheet
        open={showDiscardConfirm}
        onClose={() => setShowDiscardConfirm(false)}
        title="¿Descartar este entreno?"
        subtitle="Se perderán las series de esta sesión. No se puede deshacer."
      >
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setShowDiscardConfirm(false)} className="h-12 rounded-xl bg-neutral-800 text-white text-sm font-semibold">
            Seguir entrenando
          </button>
          <button onClick={handleDiscard} className="h-12 rounded-xl bg-[#E5484D] text-white text-sm font-bold">
            Descartar
          </button>
        </div>
      </Sheet>

      {/* Elegir ejercicio (añadir o cambiar) */}
      <ExercisePickerModal
        isOpen={isPickerOpen || !!swapFor}
        onClose={() => {
          setIsPickerOpen(false);
          setSwapFor(null);
        }}
        onSelectExercise={(ex) => {
          if (swapFor) {
            handleSwapExercise(swapFor, ex);
            setSwapFor(null);
          } else handleAddExercise(ex);
        }}
      />

      {activePlateCalcWeight !== null && (
        <PlateCalculatorModal
          isOpen={true}
          initialWeight={activePlateCalcWeight}
          onClose={() => {
            setActivePlateCalcWeight(null);
            setActivePlateTargetSet(null);
          }}
          onSelectWeight={(weight) => {
            if (activePlateTargetSet) handleUpdateSet(activePlateTargetSet.exId, activePlateTargetSet.setId, 'weight', weight);
          }}
        />
      )}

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

      {liveVideoExercise && (
        <ExerciseVideoModal exercise={liveVideoExercise} isOpen={!!liveVideoExercise} onClose={() => setLiveVideoExercise(null)} />
      )}

      {/* Historial del ejercicio */}
      <Sheet
        open={!!exerciseHistoryTarget}
        onClose={() => setExerciseHistoryTarget(null)}
        title="Historial"
        subtitle={exerciseHistoryTarget?.name}
      >
        {exerciseHistoryTarget &&
          (() => {
            const target = workout.exercises.find((e) => e.exerciseId === exerciseHistoryTarget.id);
            const hist = storage.getExerciseHistory(
              exerciseHistoryTarget.id,
              6,
              target ? cableFilterFor(target.exercise, target.cableId) : undefined
            );
            if (hist.length === 0) {
              return <p className="py-8 text-center text-sm text-neutral-500">Todavía no has hecho este ejercicio.</p>;
            }
            return (
              <ListGroup className="bg-neutral-800/60">
                {hist.map((session, sI) => (
                  <div key={sI} className="px-4 py-3 space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-white truncate">
                        {session.workoutTitle}
                        {session.cableName && <span className="text-[#8FB4FF] font-normal"> · {session.cableName}</span>}
                      </span>
                      <span className="shrink-0 text-xs text-neutral-500">
                        {new Date(session.date).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })}
                      </span>
                    </div>
                    <p className="font-mono text-[15px] text-neutral-300">
                      {session.sets.map((s) => `${s.weight}×${s.reps}`).join('   ')}
                    </p>
                  </div>
                ))}
              </ListGroup>
            );
          })()}
      </Sheet>
    </div>
  );

  function linkedOrNot(i: number) {
    return isLinkedWithNext(workout!.exercises, i);
  }
};
