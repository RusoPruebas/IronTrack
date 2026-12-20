import { Exercise, RoutineTemplate, SetType, WorkoutExercise, WorkoutSet } from '../types/gym';
import { storage, gymDependent } from './storage';
import { weightIncrement } from './progression';
import { fitTypes } from './setTypes';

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
  fallback: { weight: number; reps: number },
  types?: SetType[]
): WorkoutSet[] {
  let prevSets = storage.getPreviousSetsForExercise(exercise.id, cableFilterFor(exercise, cableId));
  // Primera vez en este gimnasio: los pesos de otro gimnasio como referencia (sin "Anterior")
  let fromOtherGym = false;
  if (prevSets.length === 0 && gymDependent(exercise.equipment) && storage.getGyms().length > 1) {
    prevSets = storage.getPreviousSetsForExercise(exercise.id, undefined, null);
    fromOtherGym = prevSets.length > 0;
  }
  if (!types || !types.some((t) => t !== 'normal')) {
    return Array.from({ length: Math.max(1, count) }).map((_, idx) => {
      const p = prevSets[idx] || (prevSets.length > 0 ? prevSets[prevSets.length - 1] : null);
      return {
        id: `s_${uid()}_${idx + 1}`,
        type: ((p?.type as SetType) || 'normal') as SetType,
        weight: p ? p.weight : fallback.weight,
        reps: p ? p.reps : fallback.reps,
        completed: false,
        previousWeight: fromOtherGym ? undefined : p?.weight,
        previousReps: fromOtherGym ? undefined : p?.reps,
      };
    });
  }

  // La rutina dice el tipo de cada serie: se empareja con la última vez por tipo
  const byType = (t: SetType) => prevSets.filter((p) => ((p.type as SetType) || 'normal') === t);
  const prevWork = prevSets.filter((p) => p.type !== 'calentamiento' && p.type !== 'dropset');
  const workW = prevWork.length ? Math.max(...prevWork.map((p) => p.weight)) : fallback.weight;
  const workR = prevWork[0]?.reps ?? fallback.reps;
  const step = weightIncrement(exercise.equipment, workW, storage.getIncrements());
  const round = (w: number) => Math.max(0, Math.round(w / step) * step);
  const warmCount = types.filter((t) => t === 'calentamiento').length;
  const WARM_PCT: Record<number, number[]> = { 1: [0.6], 2: [0.5, 0.7], 3: [0.4, 0.6, 0.8] };
  const WARM_REPS: Record<number, number[]> = { 1: [8], 2: [10, 6], 3: [10, 8, 5] };
  const seen: Record<string, number> = {};
  let lastW = workW;
  return types.slice(0, Math.max(1, count)).map((t, idx) => {
    const k = (seen[t] = (seen[t] ?? -1) + 1);
    const same = byType(t);
    const p = same[k] || null;
    let weight: number;
    let reps: number;
    if (p) {
      weight = p.weight;
      reps = p.reps;
    } else if (t === 'calentamiento') {
      const pct = (WARM_PCT[warmCount] || WARM_PCT[3])[Math.min(k, 2)] ?? 0.5;
      weight = round(workW * pct);
      reps = (WARM_REPS[warmCount] || WARM_REPS[3])[Math.min(k, 2)] ?? 8;
    } else if (t === 'dropset') {
      weight = round(lastW * 0.8);
      reps = workR;
    } else {
      const pw = prevWork[Math.min(k, prevWork.length - 1)];
      weight = pw ? pw.weight : fallback.weight;
      reps = pw ? pw.reps : fallback.reps;
    }
    if (t !== 'calentamiento') lastW = weight;
    return {
      id: `s_${uid()}_${idx + 1}`,
      type: t,
      weight,
      reps,
      completed: false,
      previousWeight: fromOtherGym ? undefined : p?.weight,
      previousReps: fromOtherGym ? undefined : p?.reps,
    };
  });
}

/** Nombre del gimnasio del que vendrían los pesos de referencia (primera vez aquí en máquina o polea) */
export function refGymFor(exercise: Exercise, cableId?: string): string | undefined {
  if (!gymDependent(exercise.equipment) || storage.getGyms().length < 2) return undefined;
  if (storage.getPreviousSetsForExercise(exercise.id, cableFilterFor(exercise, cableId)).length > 0) return undefined;
  return storage.getLastGymNameForExercise(exercise.id);
}

/** Nota de la última vez, salvo que ya sea la nota fija de la rutina */
function lastNoteUnless(exerciseId: string, routineNote?: string): string | undefined {
  const n = storage.getLastNoteForExercise(exerciseId);
  return n && n !== routineNote?.trim() ? n : undefined;
}

/** Ejercicio de entreno a partir de una línea de rutina */
export function buildFromRoutineItem(reItem: RoutineExercise, exercise: Exercise): WorkoutExercise {
  const repsMax = reItem.repsMax ?? reItem.defaultReps;
  const repsMin = reItem.repsMin ?? reItem.defaultReps;
  const cableId =
    exercise.equipment === 'polea'
      ? (reItem.cableId && storage.isCableHere(reItem.cableId) ? reItem.cableId : storage.getLastCableForExercise(exercise.id))
      : undefined;
  const prevCount = storage.getPreviousSetsForExercise(exercise.id, cableFilterFor(exercise, cableId)).length;
  return {
    id: `we_${uid()}`,
    exerciseId: reItem.exerciseId,
    exercise,
    sets: buildSets(
      exercise,
      cableId,
      reItem.targetSets || prevCount || 3,
      { weight: reItem.defaultWeight ?? 0, reps: repsMax || 10 },
      reItem.setTypes ? fitTypes(reItem.setTypes, reItem.targetSets || 3) : undefined
    ),
    restSeconds: reItem.restSeconds ?? 90,
    routineNotes: reItem.notes,
    lastNote: lastNoteUnless(exercise.id, reItem.notes),
    repsMin,
    repsMax,
    cableId,
    supersetId: reItem.supersetId,
    refGym: refGymFor(exercise, cableId),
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
    lastNote: lastNoteUnless(exercise.id, fromRoutine?.notes),
    restSeconds: fromRoutine?.restSeconds ?? 90,
    sets: buildSets(exercise, cableId, prevCount > 0 ? Math.min(prevCount, 4) : 3, {
      weight: 20,
      reps: repsMax || 10,
    }),
    repsMin,
    repsMax,
    cableId,
    refGym: refGymFor(exercise, cableId),
  };
}

/** Dos series de calentamiento (50 % × 10 y 70 % × 6) para un peso de trabajo, redondeadas a pesos que existen */
export function warmupFor(exercise: Exercise, workWeight: number): { weight: number; reps: number }[] {
  const step = weightIncrement(exercise.equipment, workWeight, storage.getIncrements());
  const r = (w: number) => Math.max(step, Math.round(w / step) * step);
  const out = [
    { weight: r(workWeight * 0.5), reps: 10 },
    { weight: r(workWeight * 0.7), reps: 6 },
  ];
  return out.filter((x, i) => x.weight < workWeight && (i === 0 || x.weight > out[0].weight));
}
