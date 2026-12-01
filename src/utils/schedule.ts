import { CompletedWorkout, RoutineTemplate } from '../types/gym';

/**
 * "Tu semana": qué rutina toca cada día (lunes = 0 … domingo = 6).
 * Los días sin rutina son de descanso: no hay aviso.
 *  - missed 'shift': si un día no vas, esa rutina pasa al siguiente día (dentro de la semana).
 *  - missed 'keep': cada rutina se queda en su día.
 */
export interface WeekPlan {
  days: (string | null)[];
  missed: 'shift' | 'keep';
  updatedAt: number;
}

export const PLAN_KEY = 'irontrack_week_plan';
export const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const DAY_LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const DAY = 86400000;

export const weekdayIndex = (d: Date = new Date()) => (d.getDay() + 6) % 7;

export const startOfWeek = (d: Date = new Date()) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - weekdayIndex(x));
  return x;
};

export function getPlan(): WeekPlan | null {
  try {
    const raw = localStorage.getItem(PLAN_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as WeekPlan;
    if (!Array.isArray(p.days) || p.days.length !== 7) return null;
    return { days: p.days.map((x) => x || null), missed: p.missed === 'keep' ? 'keep' : 'shift', updatedAt: p.updatedAt || 0 };
  } catch {
    return null;
  }
}

export function savePlan(plan: Omit<WeekPlan, 'updatedAt'>): WeekPlan {
  const p: WeekPlan = { ...plan, updatedAt: Date.now() };
  try {
    localStorage.setItem(PLAN_KEY, JSON.stringify(p));
  } catch {
    /* sin espacio */
  }
  return p;
}

/** El plan con las rutinas que ya no existen quitadas. null si no hay ningún día con rutina. */
export function activePlan(routines: RoutineTemplate[], plan: WeekPlan | null = getPlan()): WeekPlan | null {
  if (!plan) return null;
  const ok = new Set(routines.filter((r) => r.exercises.length > 0).map((r) => r.id));
  const days = plan.days.map((id) => (id && ok.has(id) ? id : null));
  return days.some(Boolean) ? { ...plan, days } : null;
}

export type TodayStatus =
  | { kind: 'train'; routine: RoutineTemplate; shifted: boolean; fromDay?: number }
  | { kind: 'done'; routine: RoutineTemplate; next: NextUp | null }
  | { kind: 'rest'; next: NextUp | null; weekDone: number; weekPlanned: number };

export interface NextUp {
  routine: RoutineTemplate;
  /** 0-6 */
  day: number;
  /** true si es la semana que viene */
  nextWeek: boolean;
}

/** Rotación de siempre (sin plan): la siguiente a la última rutina que hiciste */
export function rotationNext(routines: RoutineTemplate[], history: CompletedWorkout[]): RoutineTemplate | null {
  const usable = routines.filter((r) => r.exercises.length > 0);
  if (usable.length === 0) return null;
  const last = history.find((w) => w.routineSourceId && usable.some((r) => r.id === w.routineSourceId));
  if (!last) return usable[0];
  const i = usable.findIndex((r) => r.id === last.routineSourceId);
  return usable[(i + 1) % usable.length];
}

interface Slot {
  day: number;
  routineId: string;
  done: boolean;
}

/** Entradas del plan de esta semana marcando las que ya se han hecho */
function weekSlots(plan: WeekPlan, history: CompletedWorkout[], now: Date): Slot[] {
  const monday = startOfWeek(now).getTime();
  const thisWeek = history.filter((w) => w.startTime >= monday && w.startTime < monday + 7 * DAY);
  const slots: Slot[] = plan.days.map((id, day) => ({ day, routineId: id!, done: false })).filter((s) => s.routineId);
  if (plan.missed === 'keep') {
    // Cada rutina cuenta solo si la hiciste ese mismo día
    slots.forEach((s) => {
      const from = monday + s.day * DAY;
      s.done = thisWeek.some((w) => w.routineSourceId === s.routineId && w.startTime >= from && w.startTime < from + DAY);
    });
  } else {
    // Se consumen en orden: un entreno de esa rutina en cualquier día de la semana la tacha
    const pool = [...thisWeek].sort((a, b) => a.startTime - b.startTime);
    slots.forEach((s) => {
      const i = pool.findIndex((w) => w.routineSourceId === s.routineId);
      if (i >= 0) {
        s.done = true;
        pool.splice(i, 1);
      }
    });
  }
  return slots;
}

function firstNextWeek(plan: WeekPlan, routines: RoutineTemplate[]): NextUp | null {
  for (let d = 0; d < 7; d++) {
    const r = plan.days[d] && routines.find((x) => x.id === plan.days[d]);
    if (r) return { routine: r, day: d, nextWeek: true };
  }
  return null;
}

/** Qué toca hoy según el plan. null si no hay plan (se usa la rotación). */
export function todayStatus(
  routines: RoutineTemplate[],
  history: CompletedWorkout[],
  now: Date = new Date()
): TodayStatus | null {
  const plan = activePlan(routines);
  if (!plan) return null;
  const today = weekdayIndex(now);
  const byId = (id: string) => routines.find((r) => r.id === id)!;
  const slots = weekSlots(plan, history, now);
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const trainedToday = history.find((w) => w.startTime >= todayStart.getTime());

  const upcoming = (): NextUp | null => {
    const s = slots.find((x) => !x.done && x.day > today);
    return s ? { routine: byId(s.routineId), day: s.day, nextWeek: false } : firstNextWeek(plan, routines);
  };

  let pending: Slot | undefined;
  if (plan.missed === 'keep') {
    pending = slots.find((s) => s.day === today && !s.done);
  } else {
    pending = slots.find((s) => !s.done && s.day <= today);
  }

  if (pending && !trainedToday) {
    return { kind: 'train', routine: byId(pending.routineId), shifted: pending.day !== today, fromDay: pending.day };
  }
  if (trainedToday) {
    const r = (trainedToday.routineSourceId && routines.find((x) => x.id === trainedToday.routineSourceId)) || null;
    if (r) return { kind: 'done', routine: r, next: upcoming() };
  }
  return {
    kind: 'rest',
    next: upcoming(),
    weekDone: slots.filter((s) => s.done).length,
    weekPlanned: slots.length,
  };
}

/**
 * La rutina que toca hoy para el botón "Empezar" (app y widget):
 * con plan, la de hoy (o la siguiente si hoy es descanso); sin plan, la rotación.
 */
export function suggestedRoutine(routines: RoutineTemplate[], history: CompletedWorkout[], now: Date = new Date()): RoutineTemplate | null {
  const st = todayStatus(routines, history, now);
  if (!st) return rotationNext(routines, history);
  if (st.kind === 'train') return st.routine;
  return st.next?.routine || rotationNext(routines, history);
}

/** Rutina prevista para un día futuro (para los avisos). null = descanso. */
export function routineForDate(routines: RoutineTemplate[], date: Date): RoutineTemplate | null | undefined {
  const plan = activePlan(routines);
  if (!plan) return undefined; // sin plan
  const id = plan.days[weekdayIndex(date)];
  return id ? routines.find((r) => r.id === id) || null : null;
}

/** "el lunes", "mañana", "hoy" */
export function whenLabel(next: NextUp, now: Date = new Date()): string {
  const today = weekdayIndex(now);
  const diff = next.nextWeek ? 7 - today + next.day : next.day - today;
  if (diff === 0) return 'hoy';
  if (diff === 1) return 'mañana';
  return `el ${DAY_NAMES[next.day].toLowerCase()}`;
}
