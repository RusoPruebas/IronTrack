import { CompletedWorkout, Exercise, Gender, MuscleGroup, StrengthRankTier, UserProfile } from '../types/gym';
import { LIFT_BENCHMARKS, TIER_CONFIG } from './ranks';

/**
 * Rangos para todos los ejercicios.
 *  - real:     los 5 básicos, con estándares por peso corporal.
 *  - estimado: variantes con barra/mancuerna, estándares derivados de un básico (aproximados).
 *  - reps:     peso corporal (dominadas, fondos...), por repeticiones máximas.
 *  - bw:       resto de ejercicios con peso libre: "× peso corporal", sin rango.
 *  - kg:       máquinas y poleas: solo kg (cada máquina es distinta).
 *  - maxreps:  peso corporal sin estándares: solo repeticiones máximas.
 */
export type RankKind = 'real' | 'estimado' | 'reps' | 'bw' | 'kg' | 'maxreps';

export const TIER_ORDER: StrengthRankTier[] = ['principiante', 'intermedio', 'avanzado', 'elite', 'titan'];

export const KIND_LABEL: Record<RankKind, string> = {
  real: 'Rango',
  estimado: 'Estimado',
  reps: 'Por reps',
  bw: '× peso corporal',
  kg: 'Máquina',
  maxreps: 'Reps',
};

export interface ExerciseRank {
  id: string;
  name: string;
  category: MuscleGroup;
  kind: RankKind;
  /** Solo en real / estimado / reps */
  tier?: StrengthRankTier;
  /** 0–5: sirve para ordenar y comparar (1 = entra en Principiante, 5 = Titán) */
  score?: number;
  /** % hacia el siguiente rango */
  progress?: number;
  nextTier?: StrengthRankTier;
  /** Lo que falta para el siguiente rango, en texto ("+7 kg", "+3 reps") */
  toNext?: string;
  e1rm: number;
  multiplier: number;
  /** Repeticiones (equivalentes a peso corporal en 'reps') */
  reps: number;
  best: { weight: number; reps: number };
  date: number;
}

// Factor respecto a un básico. En mancuernas, el peso es el de UNA mancuerna.
const ESTIMATED: Record<string, { base: string; factor: number }> = {
  ex_close_grip_bench_press: { base: 'bench_press', factor: 0.9 },
  ex_incline_bench_press_barbell: { base: 'bench_press', factor: 0.82 },
  ex_incline_bench_press_smith: { base: 'bench_press', factor: 0.85 },
  ex_dumbbell_bench_press: { base: 'bench_press', factor: 0.37 },
  ex_incline_dumbbell_press: { base: 'bench_press', factor: 0.33 },
  ex_decline_dumbbell_press: { base: 'bench_press', factor: 0.38 },
  ex_skull_crushers_ez_bar: { base: 'bench_press', factor: 0.35 },
  ex_overhead_db_tricep_extension: { base: 'bench_press', factor: 0.3 },
  ex_barbell_curl: { base: 'bench_press', factor: 0.45 },
  ex_dumbbell_hammer_curl: { base: 'bench_press', factor: 0.22 },
  ex_alternating_dumbbell_curl: { base: 'bench_press', factor: 0.21 },
  ex_front_squat_barbell: { base: 'back_squat', factor: 0.82 },
  ex_smith_squat: { base: 'back_squat', factor: 0.95 },
  ex_hip_thrust_barbell: { base: 'back_squat', factor: 1.15 },
  ex_romanian_deadlift_barbell: { base: 'deadlift', factor: 0.75 },
  ex_romanian_deadlift_dumbbell: { base: 'deadlift', factor: 0.33 },
  ex_good_morning: { base: 'deadlift', factor: 0.4 },
  ex_barbell_shrugs: { base: 'deadlift', factor: 0.85 },
  ex_dumbbell_shrugs: { base: 'deadlift', factor: 0.34 },
  ex_seated_dumbbell_shoulder_press: { base: 'overhead_press', factor: 0.45 },
  ex_arnold_press: { base: 'overhead_press', factor: 0.4 },
  ex_smith_shoulder_press: { base: 'overhead_press', factor: 1.05 },
  ex_lateral_raise_dumbbell: { base: 'overhead_press', factor: 0.2 },
  ex_pendlay_row: { base: 'barbell_row', factor: 0.95 },
  ex_yates_row: { base: 'barbell_row', factor: 1.05 },
  ex_smith_row: { base: 'barbell_row', factor: 1.0 },
  ex_dumbbell_row_unilateral: { base: 'barbell_row', factor: 0.53 },
  ex_chest_supported_db_row: { base: 'barbell_row', factor: 0.4 },
  // Nuevos
  ex_decline_bench_press_barbell: { base: 'bench_press', factor: 1.05 },
  ex_reverse_grip_bench_press: { base: 'bench_press', factor: 0.9 },
  ex_floor_press: { base: 'bench_press', factor: 0.85 },
  ex_straight_bar_curl: { base: 'bench_press', factor: 0.45 },
  ex_concentration_curl: { base: 'bench_press', factor: 0.2 },
  ex_sumo_deadlift: { base: 'deadlift', factor: 1.0 },
  ex_trap_bar_deadlift: { base: 'deadlift', factor: 1.05 },
  ex_rack_pull: { base: 'deadlift', factor: 1.15 },
  ex_stiff_leg_deadlift: { base: 'deadlift', factor: 0.7 },
  ex_power_clean: { base: 'deadlift', factor: 0.55 },
  ex_seated_barbell_press: { base: 'overhead_press', factor: 0.95 },
  ex_standing_dumbbell_press: { base: 'overhead_press', factor: 0.4 },
  ex_z_press: { base: 'overhead_press', factor: 0.85 },
};

// Repeticiones máximas a peso corporal: [principiante, intermedio, avanzado, élite, titán]
const REP_STANDARDS: Record<string, Record<Gender, number[]>> = {
  ex_pullups: { male: [1, 6, 12, 20, 28], female: [1, 3, 7, 12, 18] },
  ex_chin_ups: { male: [1, 7, 13, 21, 30], female: [1, 4, 8, 13, 20] },
  ex_chest_dips: { male: [3, 10, 20, 30, 40], female: [1, 4, 10, 18, 25] },
  ex_pushups: { male: [5, 20, 35, 50, 70], female: [2, 10, 20, 32, 45] },
  ex_bench_dips: { male: [5, 15, 25, 40, 55], female: [3, 10, 18, 28, 40] },
  ex_hanging_leg_raise: { male: [3, 10, 18, 25, 35], female: [2, 7, 13, 20, 28] },
  ex_nordic_curls: { male: [1, 3, 6, 10, 15], female: [1, 2, 4, 7, 11] },
  ex_triceps_dips: { male: [3, 10, 20, 30, 40], female: [1, 4, 10, 18, 25] },
  ex_diamond_pushups: { male: [3, 12, 25, 40, 55], female: [1, 6, 14, 24, 35] },
  ex_inverted_row: { male: [3, 10, 18, 25, 35], female: [1, 6, 12, 18, 25] },
  ex_incline_pushups: { male: [8, 25, 40, 60, 80], female: [4, 15, 28, 42, 60] },
  ex_decline_pushups: { male: [3, 15, 28, 42, 60], female: [1, 7, 15, 25, 38] },
  ex_toes_to_bar: { male: [1, 5, 12, 20, 30], female: [1, 3, 8, 14, 22] },
};

// Ejercicios que no tiene sentido puntuar (tiempo, asistencia, cardio)
const UNRANKED = new Set([
  'ex_plank',
  'ex_assisted_dip_machine',
  'ex_assisted_pullup_machine',
  'ex_farmers_walk',
  'ex_suitcase_carry',
  'ex_side_plank',
  'ex_dead_hang',
]);

const BASE_BY_EXERCISE: Record<string, string> = Object.fromEntries(
  LIFT_BENCHMARKS.map((b) => [b.defaultExerciseId, b.id])
);

/** 1RM estimado (Epley). Por encima de 15 reps la fórmula se dispara, así que se limita. */
export const estimate1RM = (weight: number, reps: number) =>
  reps <= 1 ? weight : weight * (1 + Math.min(reps, 15) / 30);

export function kindFor(ex: Pick<Exercise, 'id' | 'equipment' | 'category'>): RankKind | null {
  if (UNRANKED.has(ex.id) || ex.category === 'cardio') return null;
  if (BASE_BY_EXERCISE[ex.id]) return 'real';
  if (ESTIMATED[ex.id]) return 'estimado';
  if (REP_STANDARDS[ex.id]) return 'reps';
  if (ex.equipment === 'maquina' || ex.equipment === 'polea') return 'kg';
  if (ex.equipment === 'peso_corporal') return 'maxreps';
  return 'bw';
}

function thresholdsFor(id: string, kind: RankKind, gender: Gender): number[] | null {
  if (kind === 'real' || kind === 'estimado') {
    const baseId = kind === 'real' ? BASE_BY_EXERCISE[id] : ESTIMATED[id].base;
    const factor = kind === 'real' ? 1 : ESTIMATED[id].factor;
    const bench = LIFT_BENCHMARKS.find((b) => b.id === baseId);
    if (!bench) return null;
    const m = bench.multipliers[gender];
    return [m.principiante, m.intermedio, m.avanzado, m.elite, m.titan].map((x) => x * factor);
  }
  if (kind === 'reps') return REP_STANDARDS[id][gender];
  return null;
}

/** Puntuación 0–5 a partir de un valor y sus 5 umbrales */
export function scoreFromThresholds(value: number, t: number[]) {
  if (value < t[0]) {
    return { tierIdx: 0, score: Math.max(0, value / t[0]), progress: Math.round((value / t[0]) * 100), next: 0 };
  }
  let i = 0;
  for (let k = t.length - 1; k >= 0; k--) {
    if (value >= t[k]) {
      i = k;
      break;
    }
  }
  if (i === t.length - 1) return { tierIdx: i, score: 5, progress: 100, next: -1 };
  const frac = (value - t[i]) / (t[i + 1] - t[i]);
  return { tierIdx: i, score: i + 1 + frac, progress: Math.round(frac * 100), next: i + 1 };
}

export function tierFromScore(score: number): StrengthRankTier {
  if (score >= 5) return 'titan';
  return TIER_ORDER[Math.max(0, Math.floor(score) - 1)] ?? 'principiante';
}

const fmtKg = (n: number) => `${Math.round(n * 10) / 10}`.replace('.', ',');

/** Calcula el rango de cada ejercicio que has hecho, a partir de tu historial */
export function computeExerciseRanks(
  history: CompletedWorkout[],
  exercises: Exercise[],
  profile: UserProfile
): ExerciseRank[] {
  const bw = Math.max(35, profile.bodyWeight || 75);
  const gender = profile.gender || 'male';
  const byId = new Map(exercises.map((e) => [e.id, e]));

  // Mejor serie por ejercicio
  const best = new Map<string, { ex: Pick<Exercise, 'id' | 'name' | 'category' | 'equipment'>; value: number; e1rm: number; reps: number; weight: number; date: number }>();
  history.forEach((w) => {
    const date = w.endTime || w.startTime;
    (w.exercises || []).forEach((we) => {
      const meta = byId.get(we.exerciseId) || we.exercise;
      if (!meta) return;
      const ex = { id: we.exerciseId, name: meta.name, category: meta.category, equipment: meta.equipment };
      const kind = kindFor(ex);
      if (!kind) return;
      (we.sets || []).forEach((s) => {
        if (!s.completed || s.type === 'calentamiento' || !(s.reps > 0)) return;
        const weight = Math.max(0, Number(s.weight) || 0);
        let value: number;
        let e1rm = 0;
        if (kind === 'reps') {
          // Con lastre: repeticiones equivalentes a peso corporal
          e1rm = estimate1RM(bw + weight, s.reps);
          value = weight > 0 ? Math.max(s.reps, 30 * (e1rm / bw - 1)) : s.reps;
        } else if (kind === 'maxreps') {
          value = s.reps;
        } else {
          if (weight <= 0) return;
          e1rm = estimate1RM(weight, s.reps);
          value = e1rm;
        }
        const cur = best.get(ex.id);
        if (!cur || value > cur.value) best.set(ex.id, { ex, value, e1rm, reps: s.reps, weight, date });
      });
    });
  });

  const out: ExerciseRank[] = [];
  best.forEach((b) => {
    const kind = kindFor(b.ex) as RankKind;
    const e1rm = Math.round(b.e1rm * 10) / 10;
    const base: ExerciseRank = {
      id: b.ex.id,
      name: b.ex.name,
      category: b.ex.category,
      kind,
      e1rm,
      multiplier: Math.round((b.e1rm / bw) * 100) / 100,
      reps: Math.round(b.value),
      best: { weight: b.weight, reps: b.reps },
      date: b.date,
    };
    const t = thresholdsFor(b.ex.id, kind, gender);
    if (t) {
      const value = kind === 'reps' ? b.value : b.e1rm / bw;
      const r = scoreFromThresholds(value, t);
      base.tier = TIER_ORDER[r.tierIdx];
      base.score = Math.round(r.score * 100) / 100;
      base.progress = r.progress;
      if (r.next >= 0) {
        base.nextTier = TIER_ORDER[r.next];
        if (kind === 'reps') base.toNext = `+${Math.max(1, Math.ceil(t[r.next] - b.value))} reps`;
        else base.toNext = `+${fmtKg(Math.max(0.5, t[r.next] * bw - b.e1rm))} kg de 1RM`;
      }
    }
    out.push(base);
  });

  const order: Record<RankKind, number> = { real: 0, estimado: 0, reps: 0, bw: 1, maxreps: 2, kg: 3 };
  return out.sort(
    (a, b) =>
      order[a.kind] - order[b.kind] ||
      (b.score ?? 0) - (a.score ?? 0) ||
      b.multiplier - a.multiplier ||
      b.e1rm - a.e1rm
  );
}

export interface OverallRank {
  score: number;
  tier: StrengthRankTier;
  tierName: string;
  badge: string;
  count: number;
}

/** Rango general = media de los ejercicios con rango (real, estimado y por reps) */
export function overallRank(ranks: Pick<ExerciseRank, 'score'>[]): OverallRank | null {
  const scored = ranks.filter((r) => typeof r.score === 'number') as { score: number }[];
  if (scored.length === 0) return null;
  const score = Math.round((scored.reduce((s, r) => s + r.score, 0) / scored.length) * 100) / 100;
  const tier = tierFromScore(score);
  return { score, tier, tierName: TIER_CONFIG[tier].name, badge: TIER_CONFIG[tier].badge, count: scored.length };
}

/** Texto corto del valor de un ejercicio */
export function rankValueText(r: Pick<ExerciseRank, 'kind' | 'e1rm' | 'multiplier' | 'reps'>): string {
  switch (r.kind) {
    case 'reps':
    case 'maxreps':
      return `${r.reps} reps`;
    case 'kg':
      return `${fmtKg(r.e1rm)} kg`;
    default:
      return `${fmtKg(r.multiplier)}× · ${fmtKg(r.e1rm)} kg`;
  }
}
