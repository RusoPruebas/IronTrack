import { Exercise, RoutineTemplate, SetType, WorkoutExercise, WorkoutSet } from '../types/gym';
import { storage } from './storage';

type RoutineExercise = RoutineTemplate['exercises'][number];

const uid = () => `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

/**
 * Filtro de polea para buscar en el historial:
 *  - ejercicios que no son de polea → sin filtro
 *  - de polea con polea elegida → esa polea
 *  - de polea sin elegir → solo sesiones sin polea
 */
export const cableFilterFor = (exercise: Exercise, cableId?: string): string | null | undefined =>
  exercise.equipment === 'polea' ? cableId ?? null : undefined;

/** Series iniciales copiando la última sesión (de esa polea, si aplica) */
export function buildSets(
  exercise: Exercise,
  cableId: string | undefined,
  count: number,
  fallback: { weight: number; reps: number }
): WorkoutSet[] {
  const prevSets = storage.getPreviousSetsForExercise(exercise.id, cableFilterFor(exercise, cableId));
  return Array.from({ length: Math.max(1, count) }).map((_, idx) => {
    const p = prevSets[idx] || (prevSets.length > 0 ? prevSets[prevSets.length - 1] : null);
    return {
      id: `s_${uid()}_${idx + 1}`,
      type: ((p?.type as SetType) || 'normal') as SetType,
      weight: p ? p.weight : fallback.weight,
      reps: p ? p.reps : fallback.reps,
      completed: false,
      previousWeight: p?.weight,
      previousReps: p?.reps,
    };
  });
}

/** Ejercicio de entreno a partir de una línea de rutina */
export function buildFromRoutineItem(reItem: RoutineExercise, exercise: Exercise): WorkoutExercise {
  const repsMax = reItem.repsMax ?? reItem.defaultReps;
  const repsMin = reItem.repsMin ?? reItem.defaultReps;
  const cableId =
    exercise.equipment === 'polea' ? reItem.cableId ?? storage.getLastCableForExercise(exercise.id) : undefined;
  const prevCount = storage.getPreviousSetsForExercise(exercise.id, cableFilterFor(exercise, cableId)).length;
  return {
    id: `we_${uid()}`,
    exerciseId: reItem.exerciseId,
    exercise,
    sets: buildSets(exercise, cableId, reItem.targetSets || prevCount || 3, {
      weight: reItem.defaultWeight ?? 0,
      reps: repsMax || 10,
    }),
    restSeconds: reItem.restSeconds ?? 90,
    routineNotes: reItem.notes,
    repsMin,
    repsMax,
    cableId,
    supersetId: reItem.supersetId,
  };
}

/** Ejercicio añadido a mano: si está en alguna rutina tuya, coge de ahí el objetivo de reps */
export function buildFreshExercise(exercise: Exercise): WorkoutExercise {
  const fromRoutine = storage
    .getRoutines()
    .flatMap((r) => r.exercises)
    .find((e) => e.exerciseId === exercise.id);
  const cableId = exercise.equipment === 'polea' ? storage.getLastCableForExercise(exercise.id) : undefined;
  const prevCount = storage.getPreviousSetsForExercise(exercise.id, cableFilterFor(exercise, cableId)).length;
  const repsMax = fromRoutine?.repsMax ?? fromRoutine?.defaultReps;
  const repsMin = fromRoutine?.repsMin ?? fromRoutine?.defaultReps;
  return {
    id: `we_${uid()}`,
    exerciseId: exercise.id,
    exercise,
    notes: '',
    restSeconds: fromRoutine?.restSeconds ?? 90,
    sets: buildSets(exercise, cableId, prevCount > 0 ? Math.min(prevCount, 4) : 3, {
      weight: 20,
      reps: repsMax || 10,
    }),
    repsMin,
    repsMax,
    cableId,
  };
}
