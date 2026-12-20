import { CompletedWorkout, Exercise, EquipmentType } from '../types/gym';

/** Materiales parecidos (si la máquina está ocupada, algo que se haga igual) */
const NEAR: Record<string, EquipmentType[]> = {
  barra: ['smith', 'mancuernas', 'maquina'],
  smith: ['barra', 'maquina', 'mancuernas'],
  mancuernas: ['barra', 'polea', 'kettlebell'],
  maquina: ['polea', 'smith', 'mancuernas'],
  polea: ['maquina', 'mancuernas'],
  kettlebell: ['mancuernas'],
  peso_corporal: ['maquina', 'polea'],
} as Record<string, EquipmentType[]>;

/**
 * Ejercicios para cambiar uno por otro: mismo músculo principal,
 * primero los que más se parecen (músculos secundarios y material) y los que ya haces.
 */
export function alternativesFor(ex: Exercise, all: Exercise[], history: CompletedWorkout[], exclude: string[] = [], n = 8): Exercise[] {
  const used = new Map<string, number>();
  history.slice(0, 60).forEach((w) => w.exercises.forEach((e) => used.set(e.exerciseId, (used.get(e.exerciseId) || 0) + 1)));
  const sec = new Set(ex.secondaryMuscles || []);
  const near = NEAR[ex.equipment] || [];
  return all
    .filter((o) => o.id !== ex.id && !exclude.includes(o.id) && o.category === ex.category)
    .map((o) => {
      let score = 0;
      (o.secondaryMuscles || []).forEach((m) => sec.has(m) && (score += 2));
      if (o.equipment !== ex.equipment) {
        const i = near.indexOf(o.equipment);
        score += i === -1 ? 0 : 3 - i;
      } else score += 1; // mismo material, pero quizá es otra máquina ocupada
      score += Math.min(4, used.get(o.id) || 0);
      return { o, score };
    })
    .sort((a, b) => b.score - a.score || a.o.name.localeCompare(b.o.name))
    .slice(0, n)
    .map((x) => x.o);
}
