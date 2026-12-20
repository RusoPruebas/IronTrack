import { CompletedWorkout, MuscleGroup, WorkoutSet, WorkoutExercise } from '../types/gym';
import { storage, gymDependent } from './storage';

const DAY = 86400000;

export type RangeKey = '4w' | '3m' | '6m' | '1y' | 'all';

export const RANGE_OPTIONS: { id: RangeKey; label: string; days: number | null }[] = [
  { id: '4w', label: '4 sem', days: 28 },
  { id: '3m', label: '3 meses', days: 91 },
  { id: '6m', label: '6 meses', days: 182 },
  { id: '1y', label: '1 año', days: 365 },
  { id: 'all', label: 'Todo', days: null },
];

export const e1rm = (weight: number, reps: number) => (reps > 0 ? weight * (1 + reps / 30) : 0);

export const workingSets = (sets: WorkoutSet[] | undefined) =>
  (sets || []).filter((s) => s.completed && s.type !== 'calentamiento' && s.reps > 0);

export const workoutTime = (w: CompletedWorkout) => w.endTime || w.startTime;

/** Lunes 00:00 de la semana de esa fecha (hora local) */
export function startOfWeek(t: number): number {
  const d = new Date(t);
  const day = (d.getDay() + 6) % 7; // lunes = 0
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - day).getTime();
}

export function rangeStart(range: RangeKey, history: CompletedWorkout[]): number {
  const opt = RANGE_OPTIONS.find((r) => r.id === range);
  if (opt?.days) return Date.now() - opt.days * DAY;
  const oldest = history.reduce((min, w) => Math.min(min, workoutTime(w)), Date.now());
  return oldest;
}

export function inRange(history: CompletedWorkout[], from: number) {
  return history.filter((w) => workoutTime(w) >= from);
}

// ---------- Volumen por semana ----------

export interface WeekPoint {
  weekStart: number;
  volume: number;
  sessions: number;
  sets: number;
}

export function weeklyVolume(history: CompletedWorkout[], from: number): WeekPoint[] {
  const first = startOfWeek(from);
  const last = startOfWeek(Date.now());
  const weeks: WeekPoint[] = [];
  for (let t = first; t <= last; t = startOfWeek(t + 8 * DAY)) {
    weeks.push({ weekStart: t, volume: 0, sessions: 0, sets: 0 });
  }
  const index = new Map(weeks.map((w, i) => [w.weekStart, i]));
  history.forEach((w) => {
    const i = index.get(startOfWeek(workoutTime(w)));
    if (i === undefined) return;
    weeks[i].sessions += 1;
    (w.exercises || []).forEach((ex) =>
      workingSets(ex.sets).forEach((s) => {
        weeks[i].volume += s.weight * s.reps;
        weeks[i].sets += 1;
      })
    );
  });
  return weeks;
}

// ---------- Evolución de un ejercicio ----------

export type ExerciseMetric = 'e1rm' | 'maxWeight' | 'volume';

export interface ExercisePoint {
  date: number;
  e1rm: number;
  maxWeight: number;
  volume: number;
  bestSet: { weight: number; reps: number };
  workoutTitle: string;
}

/**
 * Dónde se hizo un ejercicio, para no mezclar pesos que no se pueden comparar:
 * en poleas, la polea; en máquinas, el gimnasio. null si da igual (barra, mancuernas…).
 */
export function exerciseContext(w: CompletedWorkout, e: WorkoutExercise): string | null {
  if (!gymDependent(e.exercise?.equipment)) return null;
  if (e.exercise.equipment === 'polea') return `c:${e.cableId || ''}`;
  return `g:${storage.gymOfWorkout(w) || ''}`;
}

export function contextLabel(key: string): string {
  if (key.startsWith('c:')) {
    const id = key.slice(2);
    if (!id) return 'Sin polea';
    const cab = storage.getAllCables().find((c) => c.id === id);
    const gym = storage.getGyms().length > 1 && cab ? storage.getGymName(cab.gymId) : undefined;
    return `${cab?.name || 'Polea'}${gym ? ` · ${gym}` : ''}`;
  }
  return storage.getGymName(key.slice(2)) || 'Gimnasio';
}

/** Poleas o gimnasios distintos en los que has hecho un ejercicio (vacío si solo uno) */
export function exerciseContexts(history: CompletedWorkout[], exerciseId: string): string[] {
  const keys = new Set<string>();
  history.forEach((w) =>
    (w.exercises || []).forEach((e) => {
      if (e.exerciseId !== exerciseId) return;
      const k = exerciseContext(w, e);
      if (k !== null && workingSets(e.sets).length) keys.add(k);
    })
  );
  return keys.size > 1 ? [...keys] : [];
}

export function exerciseSeries(history: CompletedWorkout[], exerciseId: string, from: number, ctx: string | null = null): ExercisePoint[] {
  const points: ExercisePoint[] = [];
  history.forEach((w) => {
    const t = workoutTime(w);
    if (t < from) return;
    const sets = (w.exercises || []).filter((e) => e.exerciseId === exerciseId && (!ctx || exerciseContext(w, e) === ctx)).flatMap((e) => workingSets(e.sets));
    const weighted = sets.filter((s) => s.weight > 0);
    if (weighted.length === 0) return;
    const best = weighted.reduce((b, s) => (e1rm(s.weight, s.reps) > e1rm(b.weight, b.reps) ? s : b));
    points.push({
      date: t,
      e1rm: Math.round(e1rm(best.weight, best.reps) * 10) / 10,
      maxWeight: Math.max(...weighted.map((s) => s.weight)),
      volume: weighted.reduce((sum, s) => sum + s.weight * s.reps, 0),
      bestSet: { weight: best.weight, reps: best.reps },
      workoutTitle: w.title,
    });
  });
  return points.sort((a, b) => a.date - b.date);
}

/** Ejercicios con peso que has hecho, del más frecuente al menos */
export function trackedExercises(history: CompletedWorkout[]): { id: string; name: string; sessions: number }[] {
  const map = new Map<string, { id: string; name: string; sessions: number }>();
  history.forEach((w) =>
    (w.exercises || []).forEach((e) => {
      if (!workingSets(e.sets).some((s) => s.weight > 0)) return;
      const cur = map.get(e.exerciseId) || { id: e.exerciseId, name: e.exercise.name, sessions: 0 };
      cur.sessions += 1;
      map.set(e.exerciseId, cur);
    })
  );
  return [...map.values()].sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name));
}

// ---------- Series por grupo muscular ----------

export const MUSCLE_LABELS: Partial<Record<MuscleGroup, string>> = {
  pecho: 'Pecho',
  espalda: 'Espalda',
  hombros: 'Hombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  cuadriceps: 'Cuádriceps',
  isquios: 'Isquios',
  gluteos: 'Glúteos',
  gemelos: 'Gemelos',
  core: 'Core',
  trapecio: 'Trapecio',
  antebrazos: 'Antebrazos',
};

/** Media de series efectivas por semana para cada músculo (el principal del ejercicio) */
export function weeklySetsByMuscle(history: CompletedWorkout[], from: number) {
  const weeks = Math.max(1, Math.round((Date.now() - startOfWeek(from)) / (7 * DAY)));
  const totals: Partial<Record<MuscleGroup, number>> = {};
  history.forEach((w) => {
    if (workoutTime(w) < from) return;
    (w.exercises || []).forEach((e) => {
      const cat = e.exercise.category;
      if (!MUSCLE_LABELS[cat]) return;
      totals[cat] = (totals[cat] || 0) + workingSets(e.sets).length;
    });
  });
  return (Object.keys(MUSCLE_LABELS) as MuscleGroup[])
    .map((m) => ({ muscle: m, label: MUSCLE_LABELS[m] as string, perWeek: Math.round(((totals[m] || 0) / weeks) * 10) / 10 }))
    .sort((a, b) => b.perWeek - a.perWeek);
}

// ---------- Récords a lo largo del tiempo ----------

export interface PrEvent {
  date: number;
  exerciseName: string;
  kind: 'peso' | '1RM';
  value: number;
  previous: number;
  set: { weight: number; reps: number };
}

/** Recorre el historial en orden y apunta cada vez que superas tu mejor marca anterior */
export function prTimeline(history: CompletedWorkout[]): PrEvent[] {
  const bestWeight = new Map<string, number>();
  const best1rm = new Map<string, number>();
  const events: PrEvent[] = [];
  [...history]
    .sort((a, b) => workoutTime(a) - workoutTime(b))
    .forEach((w) => {
      (w.exercises || []).forEach((e) => {
        const ctx = exerciseContext(w, e);
        const key = ctx ? `${e.exerciseId}@${ctx}` : e.exerciseId;
        const sets = workingSets(e.sets).filter((s) => s.weight > 0);
        if (sets.length === 0) return;
        const top = sets.reduce((b, s) => (s.weight > b.weight ? s : b));
        const top1 = sets.reduce((b, s) => (e1rm(s.weight, s.reps) > e1rm(b.weight, b.reps) ? s : b));
        const prevW = bestWeight.get(key);
        const prev1 = best1rm.get(key);
        const cur1 = Math.round(e1rm(top1.weight, top1.reps));
        if (prevW !== undefined && top.weight > prevW) {
          events.push({ date: workoutTime(w), exerciseName: e.exercise.name, kind: 'peso', value: top.weight, previous: prevW, set: { weight: top.weight, reps: top.reps } });
        } else if (prev1 !== undefined && cur1 > prev1) {
          events.push({ date: workoutTime(w), exerciseName: e.exercise.name, kind: '1RM', value: cur1, previous: prev1, set: { weight: top1.weight, reps: top1.reps } });
        }
        bestWeight.set(key, Math.max(prevW ?? 0, top.weight));
        best1rm.set(key, Math.max(prev1 ?? 0, cur1));
      });
    });
  return events.sort((a, b) => b.date - a.date);
}

// ---------- Constancia (calendario) ----------

export interface DayCell {
  date: number;
  volume: number;
  sessions: number;
  future: boolean;
}

/** Últimas N semanas, día a día (columnas = semanas, de lunes a domingo) */
export function trainingCalendar(history: CompletedWorkout[], weeks = 16): DayCell[][] {
  const thisWeek = startOfWeek(Date.now());
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const byDay = new Map<number, { volume: number; sessions: number }>();
  history.forEach((w) => {
    const d = new Date(workoutTime(w));
    const key = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const cur = byDay.get(key) || { volume: 0, sessions: 0 };
    cur.sessions += 1;
    (w.exercises || []).forEach((e) => workingSets(e.sets).forEach((s) => (cur.volume += s.weight * s.reps)));
    byDay.set(key, cur);
  });
  const cols: DayCell[][] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const ws = new Date(thisWeek);
    const col: DayCell[] = [];
    for (let d = 0; d < 7; d++) {
      const date = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() - i * 7 + d).getTime();
      const v = byDay.get(date);
      col.push({ date, volume: v?.volume || 0, sessions: v?.sessions || 0, future: date > todayStart });
    }
    cols.push(col);
  }
  return cols;
}

export function weeklyStreak(history: CompletedWorkout[]): number {
  // Semanas seguidas (hasta esta o la anterior) con al menos un entreno
  const weeks = new Set(history.map((w) => startOfWeek(workoutTime(w))));
  let t = startOfWeek(Date.now());
  if (!weeks.has(t)) t = startOfWeek(t - DAY);
  let streak = 0;
  while (weeks.has(t)) {
    streak++;
    t = startOfWeek(t - DAY);
  }
  return streak;
}

// ---------- Formato ----------

export const fmtNum = (n: number, decimals = 0) =>
  n.toLocaleString('es-ES', { maximumFractionDigits: decimals, minimumFractionDigits: 0 });

export const fmtCompact = (n: number) => {
  if (Math.abs(n) >= 1_000_000) return `${fmtNum(n / 1_000_000, 1)} M`;
  if (Math.abs(n) >= 1000) return `${fmtNum(n / 1000, n >= 10000 ? 0 : 1)} K`;
  return fmtNum(n);
};

export const fmtDate = (t: number, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  new Date(t).toLocaleDateString('es-ES', opts);

// ---------- Mapa muscular por periodo ----------

export type BodyPeriod = 'week' | 'avg4' | 'all';

export interface MuscleLoad {
  /** Series del periodo (en "media 4 sem", series por semana). El músculo secundario cuenta media serie. */
  sets: Partial<Record<MuscleGroup, number>>;
  /** Ejercicios que más han trabajado cada músculo, de más a menos series */
  exercises: Partial<Record<MuscleGroup, { name: string; sets: number }[]>>;
  totalSets: number;
}

export function muscleLoad(history: CompletedWorkout[], period: BodyPeriod, now = Date.now()): MuscleLoad {
  const from = period === 'week' ? startOfWeek(now) : period === 'avg4' ? startOfWeek(now) - 3 * 7 * DAY : 0;
  const divisor = period === 'avg4' ? 4 : 1;
  const sets: Partial<Record<MuscleGroup, number>> = {};
  const ex: Partial<Record<MuscleGroup, Record<string, number>>> = {};
  let totalSets = 0;
  const add = (m: MuscleGroup, n: number, name: string) => {
    if (!MUSCLE_LABELS[m]) return;
    sets[m] = (sets[m] || 0) + n;
    const byEx = (ex[m] = ex[m] || {});
    byEx[name] = (byEx[name] || 0) + n;
  };
  history.forEach((w) => {
    if (workoutTime(w) < from) return;
    (w.exercises || []).forEach((e) => {
      const n = workingSets(e.sets).length;
      if (!n) return;
      totalSets += n;
      add(e.exercise.category, n, e.exercise.name);
      (e.exercise.secondaryMuscles || []).forEach((s) => s !== e.exercise.category && add(s, n * 0.5, e.exercise.name));
    });
  });
  const round = (v: number) => Math.round((v / divisor) * 10) / 10;
  (Object.keys(sets) as MuscleGroup[]).forEach((m) => (sets[m] = round(sets[m] || 0)));
  const exercises: MuscleLoad['exercises'] = {};
  (Object.keys(ex) as MuscleGroup[]).forEach((m) => {
    exercises[m] = Object.entries(ex[m] || {})
      .map(([name, n]) => ({ name, sets: round(n) }))
      .sort((a, b) => b.sets - a.sets);
  });
  return { sets, exercises, totalSets: Math.round(totalSets / divisor) };
}
