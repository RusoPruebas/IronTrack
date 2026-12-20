import { CompletedWorkout, MuscleGroup, Gender } from '../types/gym';
import { LIFT_BENCHMARKS } from './ranks';
import { e1rm, MUSCLE_LABELS, prTimeline, startOfWeek, workingSets, workoutTime } from './stats';
import { stageForWeeks, MASCOT_STAGES } from '../components/Mascot/mascotSvg';

/**
 * Wrapped: resumen de un mes (o de un año) con tus entrenos.
 * Todo se calcula con el historial del móvil.
 */

const DAY = 86400000;
export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export interface WrappedPeriod {
  kind: 'month' | 'year';
  year: number;
  /** 0-11 (solo mes) */
  month?: number;
}

export const periodKey = (p: WrappedPeriod) => (p.kind === 'year' ? `${p.year}` : `${p.year}-${String((p.month ?? 0) + 1).padStart(2, '0')}`);
export const periodName = (p: WrappedPeriod) => (p.kind === 'year' ? `${p.year}` : MONTHS[p.month ?? 0]);
export const periodTitle = (p: WrappedPeriod) => (p.kind === 'year' ? `Tu ${p.year}` : `Tu ${MONTHS[p.month ?? 0]}`);

export function periodRange(p: WrappedPeriod): { from: number; to: number } {
  if (p.kind === 'year') return { from: new Date(p.year, 0, 1).getTime(), to: new Date(p.year + 1, 0, 1).getTime() };
  return { from: new Date(p.year, p.month!, 1).getTime(), to: new Date(p.year, p.month! + 1, 1).getTime() };
}

export function previousPeriod(p: WrappedPeriod): WrappedPeriod {
  if (p.kind === 'year') return { kind: 'year', year: p.year - 1 };
  return p.month === 0 ? { kind: 'month', year: p.year - 1, month: 11 } : { kind: 'month', year: p.year, month: p.month! - 1 };
}

const dayKey = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/** Días distintos con entreno en el periodo */
export function trainedDaysIn(history: CompletedWorkout[], p: WrappedPeriod): number {
  const { from, to } = periodRange(p);
  return new Set(history.filter((w) => workoutTime(w) >= from && workoutTime(w) < to).map((w) => dayKey(workoutTime(w)))).size;
}

/** Semanas seguidas con entreno hasta una fecha (incluida esa semana si tiene entreno) */
function streakAt(history: CompletedWorkout[], at: number): number {
  const weeks = new Set(history.filter((w) => workoutTime(w) < at).map((w) => startOfWeek(workoutTime(w))));
  let t = startOfWeek(at - 1);
  if (!weeks.has(t)) t = startOfWeek(t - DAY);
  let n = 0;
  while (weeks.has(t)) {
    n++;
    t = startOfWeek(t - DAY);
  }
  return n;
}

export interface WrappedRecord {
  name: string;
  before: string;
  after: string;
}

export interface WrappedData {
  period: WrappedPeriod;
  workouts: number;
  days: number;
  /** Días del periodo con entreno (inicio del día), para el calendario */
  dayList: number[];
  perWeek: number;
  daysPrev: number;
  minutes: number;
  volume: number;
  volumePrev: number;
  /** Kilos por semana (mes) o por mes (año) */
  buckets: { label: string; volume: number }[];
  star: { name: string; sets: number; sessions: number; first1rm: number; last1rm: number; points: number[] } | null;
  records: WrappedRecord[];
  recordCount: number;
  stageStart: number;
  stageEnd: number;
  streakEnd: number;
  muscles: { name: string; sets: number }[];
  weakest: { name: string; sets: number } | null;
  favoriteHour: number | null;
}

const fmtW = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

export function buildWrapped(history: CompletedWorkout[], p: WrappedPeriod): WrappedData {
  const { from, to } = periodRange(p);
  const inP = history.filter((w) => workoutTime(w) >= from && workoutTime(w) < to);
  const prev = previousPeriod(p);
  const pr = periodRange(prev);
  const inPrev = history.filter((w) => workoutTime(w) >= pr.from && workoutTime(w) < pr.to);

  const dayList = Array.from(new Set(inP.map((w) => dayKey(workoutTime(w))))).sort((a, b) => a - b);
  const days = dayList.length;
  const spanDays = Math.max(1, Math.round((Math.min(to, Date.now()) - from) / DAY));
  const perWeek = Math.round((days / (spanDays / 7)) * 10) / 10;
  const volume = Math.round(inP.reduce((t, w) => t + (w.totalVolumeKg || 0), 0));
  const volumePrev = Math.round(inPrev.reduce((t, w) => t + (w.totalVolumeKg || 0), 0));
  const minutes = Math.round(inP.reduce((t, w) => t + (w.durationSeconds || 0), 0) / 60);

  // Kilos por semana del mes (1-7, 8-14…) o por mes del año
  let buckets: { label: string; volume: number }[];
  if (p.kind === 'month') {
    const daysInMonth = new Date(p.year, p.month! + 1, 0).getDate();
    const n = Math.ceil(daysInMonth / 7);
    buckets = Array.from({ length: n }, (_, i) => ({ label: `Sem ${i + 1}`, volume: 0 }));
    inP.forEach((w) => {
      const i = Math.min(n - 1, Math.floor((new Date(workoutTime(w)).getDate() - 1) / 7));
      buckets[i].volume += w.totalVolumeKg || 0;
    });
  } else {
    buckets = MONTHS.map((m) => ({ label: m.slice(0, 3), volume: 0 }));
    inP.forEach((w) => (buckets[new Date(workoutTime(w)).getMonth()].volume += w.totalVolumeKg || 0));
  }

  // Ejercicio estrella: el de más series
  const byEx = new Map<string, { name: string; sets: number; sessions: number; points: { t: number; v: number }[] }>();
  inP.forEach((w) =>
    (w.exercises || []).forEach((e) => {
      const ws = workingSets(e.sets);
      if (!ws.length) return;
      const cur = byEx.get(e.exerciseId) || { name: e.exercise.name, sets: 0, sessions: 0, points: [] };
      cur.sets += ws.length;
      cur.sessions += 1;
      const best = Math.max(...ws.map((s) => e1rm(s.weight, s.reps)));
      if (best > 0) cur.points.push({ t: workoutTime(w), v: Math.round(best * 10) / 10 });
      byEx.set(e.exerciseId, cur);
    })
  );
  const starRaw = [...byEx.values()].sort((a, b) => b.sets - a.sets || b.sessions - a.sessions)[0];
  const star = starRaw
    ? (() => {
        const pts = starRaw.points.sort((a, b) => a.t - b.t).map((x) => x.v);
        return {
          name: starRaw.name,
          sets: starRaw.sets,
          sessions: starRaw.sessions,
          first1rm: Math.round(pts[0] || 0),
          last1rm: Math.round(pts.length ? Math.max(...pts.slice(-2)) : 0),
          points: pts,
        };
      })()
    : null;

  // Récords del periodo (contra tu mejor marca anterior)
  const events = prTimeline(history).filter((e) => e.date >= from && e.date < to);
  const byName = new Map<string, { first: (typeof events)[number]; last: (typeof events)[number] }>();
  [...events].reverse().forEach((e) => {
    const cur = byName.get(e.exerciseName);
    if (!cur) byName.set(e.exerciseName, { first: e, last: e });
    else cur.last = e;
  });
  const records: WrappedRecord[] = [...byName.entries()]
    .map(([name, { first, last }]) => {
      const unit = last.kind === 'peso' ? ' kg' : ' kg 1RM';
      return { name, before: `${fmtW(first.previous)}${unit}`, after: last.kind === 'peso' ? `${fmtW(last.set.weight)} kg × ${last.set.reps}` : `${fmtW(last.value)}${unit}`, gain: last.value - first.previous };
    })
    .sort((a, b) => b.gain - a.gain)
    .map(({ name, before, after }) => ({ name, before, after }));

  // Mancuerna al principio y al final
  const endAt = Math.min(to, Date.now());
  const streakEnd = streakAt(history, endAt);
  const stageEnd = stageForWeeks(streakEnd);
  const stageStart = stageForWeeks(streakAt(history, from));

  // Músculos
  const ms: Partial<Record<MuscleGroup, number>> = {};
  inP.forEach((w) =>
    (w.exercises || []).forEach((e) => {
      const n = workingSets(e.sets).length;
      if (!n) return;
      const add = (m: MuscleGroup, k: number) => MUSCLE_LABELS[m] && (ms[m] = (ms[m] || 0) + k);
      add(e.exercise.category, n);
      (e.exercise.secondaryMuscles || []).forEach((s) => s !== e.exercise.category && add(s, n * 0.5));
    })
  );
  const ranked = (Object.keys(MUSCLE_LABELS) as MuscleGroup[])
    .map((m) => ({ name: MUSCLE_LABELS[m]!, sets: Math.round(ms[m] || 0) }))
    .sort((a, b) => b.sets - a.sets);
  const muscles = ranked.filter((m) => m.sets > 0).slice(0, 3);
  // El que se ha quedado más corto (de los grandes, para no decir "antebrazos")
  const big = ['Pecho', 'Espalda', 'Hombro', 'Cuádriceps', 'Isquios', 'Glúteo', 'Bíceps', 'Tríceps'];
  const weakest = ranked.filter((m) => big.includes(m.name)).sort((a, b) => a.sets - b.sets)[0] || null;

  // Hora favorita
  const hours = new Array(24).fill(0);
  inP.forEach((w) => hours[new Date(w.startTime).getHours()]++);
  const maxH = Math.max(...hours);
  const favoriteHour = maxH > 0 ? hours.indexOf(maxH) : null;

  return {
    period: p,
    workouts: inP.length,
    days,
    dayList,
    perWeek,
    daysPrev: new Set(inPrev.map((w) => dayKey(workoutTime(w)))).size,
    minutes,
    volume,
    volumePrev,
    buckets: buckets.map((b) => ({ ...b, volume: Math.round(b.volume) })),
    star,
    records: records.slice(0, 4),
    recordCount: records.length,
    stageStart,
    stageEnd,
    streakEnd,
    muscles,
    weakest: weakest && weakest.sets < (p.kind === 'year' ? 100 : 20) ? weakest : null,
    favoriteHour,
  };
}

/** Comparación divertida para los kilos */
export function volumeComparison(kg: number): { n: number; what: string; icon: 'car' | 'elephant' | 'plane' } {
  if (kg >= 300000) return { n: Math.round(kg / 41000), what: 'aviones', icon: 'plane' }; // un A320 vacío ≈ 41 t
  if (kg >= 30000) return { n: Math.round(kg / 1500), what: 'coches', icon: 'car' };
  if (kg >= 6000) return { n: Math.round((kg / 5000) * 10) / 10, what: 'elefantes', icon: 'elephant' };
  return { n: Math.max(1, Math.round(kg / 1500)), what: kg >= 1500 ? 'coches' : 'coche', icon: 'car' };
}

export const stageName = (i: number) => MASCOT_STAGES[i]?.name || MASCOT_STAGES[0].name;

// ---------- Cuándo enseñarlo ----------

const SEEN_KEY = 'irontrack_wrapped_seen';

function seen(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]');
  } catch {
    return [];
  }
}

export function markWrappedSeen(p: WrappedPeriod) {
  try {
    const s = seen();
    if (!s.includes(periodKey(p))) localStorage.setItem(SEEN_KEY, JSON.stringify([...s, periodKey(p)].slice(-40)));
  } catch {
    /* nada */
  }
}

/**
 * El resumen listo para enseñar: los 10 primeros días de cada mes, el del mes anterior;
 * en enero, también el del año. Solo si hubo al menos 2 entrenos.
 */
export function pendingWrapped(history: CompletedWorkout[], now = new Date()): WrappedPeriod | null {
  if (now.getDate() > 10) return null;
  const s = seen();
  const candidates: WrappedPeriod[] = [];
  if (now.getMonth() === 0) candidates.push({ kind: 'year', year: now.getFullYear() - 1 });
  candidates.push(now.getMonth() === 0 ? { kind: 'month', year: now.getFullYear() - 1, month: 11 } : { kind: 'month', year: now.getFullYear(), month: now.getMonth() - 1 });
  return candidates.find((p) => !s.includes(periodKey(p)) && countIn(history, p) >= 2) || null;
}

const countIn = (history: CompletedWorkout[], p: WrappedPeriod) => {
  const { from, to } = periodRange(p);
  return history.filter((w) => workoutTime(w) >= from && workoutTime(w) < to).length;
};

/** Meses (y años) con entrenos, del más reciente al más antiguo, para verlos cuando quieras */
export function availableWrapped(history: CompletedWorkout[], now = new Date()): WrappedPeriod[] {
  const months = [...new Set(history.map((w) => {
    const d = new Date(workoutTime(w));
    return d.getFullYear() * 12 + d.getMonth();
  }))].sort((a, b) => b - a);
  const res: WrappedPeriod[] = [];
  let lastYear: number | null = null;
  months.forEach((k) => {
    const year = Math.floor(k / 12);
    // Al empezar los meses de un año ya terminado, primero el resumen de ese año
    if (year !== lastYear && year < now.getFullYear()) res.push({ kind: 'year', year });
    lastYear = year;
    res.push({ kind: 'month', year, month: k % 12 });
  });
  return res.slice(0, 24);
}

// ---------- Resumen del año: pantallas extra ----------


export interface YearExtras {
  months: { days: number; volume: number }[];
  bestMonth: number | null;
  bestWeek: { start: number; workouts: number; volume: number; days: boolean[] } | null;
  hours: number;
  workouts: number;
  avgMinutes: number;
  evolution: { name: string; from: number; to: number }[];
  percentiles: { name: string; pct: number }[];
  title: { name: string; phrase: string; reasons: [string, string][] };
}

const LIFTS = ['bench_press', 'back_squat', 'deadlift'];

/** % de gente que entrena por debajo de ti, según las tablas de fuerza de los rangos (estimación) */
export function strengthPercentile(est1rm: number, bodyWeight: number, gender: Gender, benchId: string): number | null {
  const b = LIFT_BENCHMARKS.find((x) => x.id === benchId);
  if (!b || est1rm <= 0) return null;
  const m = b.multipliers[gender] || b.multipliers.male;
  const r = est1rm / Math.max(35, bodyWeight || 75);
  const pts: [number, number][] = [
    [0, 0],
    [m.principiante, 20],
    [m.intermedio, 50],
    [m.avanzado, 80],
    [m.elite, 95],
    [m.titan, 99],
  ];
  if (r >= m.titan) return 99;
  for (let i = 1; i < pts.length; i++) {
    if (r <= pts[i][0]) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      return Math.max(1, Math.round(y0 + ((r - x0) / (x1 - x0)) * (y1 - y0)));
    }
  }
  return 99;
}

const matchesBench = (exerciseId: string, name: string, benchId: string) => {
  const b = LIFT_BENCHMARKS.find((x) => x.id === benchId);
  if (!b) return false;
  if (exerciseId === b.defaultExerciseId) return true;
  const n = name.toLowerCase();
  // El peso muerto rumano, el press inclinado, etc. no son el básico
  if (/rumano|rdl|inclinad|declinad|mancuerna|multipower|smith|frontal|búlgara|bulgara/.test(n)) return false;
  return n.includes(b.name.toLowerCase()) || n.startsWith(LIFT_SHORT[benchId]?.toLowerCase() || '#');
};

const LIFT_SHORT: Record<string, string> = { bench_press: 'Press de banca', back_squat: 'Sentadilla', deadlift: 'Peso muerto' };

export function buildYearExtras(history: CompletedWorkout[], year: number, profile: { bodyWeight: number; gender: Gender }): YearExtras {
  const from = new Date(year, 0, 1).getTime();
  const to = new Date(year + 1, 0, 1).getTime();
  const inY = history.filter((w) => workoutTime(w) >= from && workoutTime(w) < to).sort((a, b) => workoutTime(a) - workoutTime(b));

  // Meses
  const months = Array.from({ length: 12 }, () => ({ days: 0, volume: 0 }));
  const daySet = new Set<string>();
  inY.forEach((w) => {
    const d = new Date(workoutTime(w));
    const k = `${d.getMonth()}-${d.getDate()}`;
    if (!daySet.has(k)) {
      daySet.add(k);
      months[d.getMonth()].days++;
    }
    months[d.getMonth()].volume += w.totalVolumeKg || 0;
  });
  const maxDays = Math.max(...months.map((m) => m.days));
  const bestMonth = maxDays > 0 ? months.reduce((bi, m, i) => (m.days > months[bi].days || (m.days === months[bi].days && m.volume > months[bi].volume) ? i : bi), 0) : null;

  // Mejor semana (más entrenos; a igualdad, más kilos)
  const weeks = new Map<number, CompletedWorkout[]>();
  inY.forEach((w) => {
    const k = startOfWeek(workoutTime(w));
    weeks.set(k, [...(weeks.get(k) || []), w]);
  });
  let bestWeek: YearExtras['bestWeek'] = null;
  weeks.forEach((ws, start) => {
    const days = new Array(7).fill(false);
    ws.forEach((w) => (days[(new Date(workoutTime(w)).getDay() + 6) % 7] = true));
    const n = days.filter(Boolean).length;
    const vol = ws.reduce((t, w) => t + (w.totalVolumeKg || 0), 0);
    if (!bestWeek || n > bestWeek.workouts || (n === bestWeek.workouts && vol > bestWeek.volume)) bestWeek = { start, workouts: n, volume: Math.round(vol), days };
  });

  const minutes = inY.reduce((t, w) => t + (w.durationSeconds || 0), 0) / 60;

  // Evolución y percentiles de los básicos
  const evolution: YearExtras['evolution'] = [];
  const percentiles: YearExtras['percentiles'] = [];
  LIFTS.forEach((id) => {
    const sessions: { t: number; top: number; best1rm: number }[] = [];
    inY.forEach((w) =>
      w.exercises.forEach((e) => {
        if (!matchesBench(e.exerciseId, e.exercise?.name || '', id)) return;
        const ws = workingSets(e.sets).filter((s) => s.weight > 0);
        if (!ws.length) return;
        sessions.push({ t: workoutTime(w), top: Math.max(...ws.map((s) => s.weight)), best1rm: Math.max(...ws.map((s) => e1rm(s.weight, s.reps))) });
      })
    );
    if (!sessions.length) return;
    const first = sessions[0].t;
    const last = sessions[sessions.length - 1].t;
    if (sessions.length >= 2 && last - first >= 28 * DAY) {
      const early = Math.max(...sessions.filter((s) => s.t <= first + 30 * DAY).map((s) => s.top));
      const late = Math.max(...sessions.filter((s) => s.t >= last - 30 * DAY).map((s) => s.top));
      evolution.push({ name: LIFT_SHORT[id], from: early, to: late });
    }
    const best = Math.max(...sessions.map((s) => s.best1rm));
    const pct = strengthPercentile(best, profile.bodyWeight, profile.gender, id);
    if (pct !== null) percentiles.push({ name: LIFT_SHORT[id], pct });
  });

  return {
    months,
    bestMonth,
    bestWeek,
    hours: Math.round(minutes / 60),
    workouts: inY.length,
    avgMinutes: inY.length ? Math.round(minutes / inY.length) : 0,
    evolution,
    percentiles,
    title: yearTitle(inY, from, to, history),
  };
}

function yearTitle(inY: CompletedWorkout[], from: number, to: number, all: CompletedWorkout[]): YearExtras['title'] {
  const end = Math.min(to, Date.now());
  const totalWeeks = Math.max(1, Math.ceil((end - startOfWeek(from)) / (7 * DAY)));
  const weekSet = new Set(inY.map((w) => startOfWeek(workoutTime(w))));
  const trainedWeeks = weekSet.size;
  // Racha más larga del año
  let longest = 0;
  let run = 0;
  for (let t = startOfWeek(from); t < end; t = startOfWeek(t + 8 * DAY)) {
    run = weekSet.has(t) ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  const n = Math.max(1, inY.length);
  const early = inY.filter((w) => new Date(w.startTime).getHours() < 9).length / n;
  const late = inY.filter((w) => new Date(w.startTime).getHours() >= 21).length / n;
  const weekend = inY.filter((w) => [0, 6].includes(new Date(w.startTime).getDay())).length / n;
  const dayCounts = new Array(7).fill(0);
  inY.forEach((w) => dayCounts[new Date(w.startTime).getDay()]++);
  const top3 = [...dayCounts].sort((a, b) => b - a).slice(0, 3).reduce((t, x) => t + x, 0) / n;
  const records = prTimeline(all).filter((e) => e.date >= from && e.date < to).length;
  const ms: Record<string, number> = {};
  inY.forEach((w) => w.exercises.forEach((e) => (ms[e.exercise.category] = (ms[e.exercise.category] || 0) + workingSets(e.sets).length)));
  const totalSets = Object.values(ms).reduce((t, x) => t + x, 0) || 1;
  const legs = ((ms.cuadriceps || 0) + (ms.isquios || 0) + (ms.gluteos || 0)) / totalSets;
  const chest = (ms.pecho || 0) / totalSets;
  const pct = (x: number) => `${Math.round(x * 100)} %`;

  const base: [string, string][] = [
    [`${trainedWeeks} de ${totalWeeks}`, 'semanas entrenadas'],
    [`${longest} ${longest === 1 ? 'semana' : 'semanas'}`, 'tu racha más larga'],
  ];
  const pick = (name: string, phrase: string, reason: [string, string]) => ({ name, phrase, reasons: [reason, ...base] as [string, string][] });

  if (inY.length >= 20 && trainedWeeks / totalWeeks >= 0.85)
    return { name: 'El Imparable', phrase: 'Llueva, haga frío o sea lunes: tú vas.', reasons: [...base, [`${totalWeeks - trainedWeeks}`, totalWeeks - trainedWeeks === 1 ? 'semana sin ir en todo el año' : 'semanas sin ir en todo el año']] };
  if (records >= 25) return pick('Rompe Récords', 'Tus marcas no duran ni un mes.', [`${records}`, 'récords batidos']);
  if (early >= 0.5) return pick('El Madrugador', 'Cuando el resto se despierta, tú ya has terminado.', [pct(early), 'de tus entrenos antes de las 9']);
  if (late >= 0.5) return pick('El Búho del Gym', 'La noche es tuya y la sala también.', [pct(late), 'de tus entrenos después de las 21']);
  if (legs >= 0.33) return pick('Piernas de Acero', 'Nunca te saltaste el día de pierna.', [pct(legs), 'de tus series fueron de pierna']);
  if (chest >= 0.25) return pick('Rey del Press', 'El banco plano ya conoce tu nombre.', [pct(chest), 'de tus series fueron de pecho']);
  if (weekend >= 0.5) return pick('Bestia de Finde', 'Entre semana, lo que toque. El finde, hierro.', [pct(weekend), 'de tus entrenos en fin de semana']);
  if (inY.length >= 15 && top3 >= 0.8) return pick('El Metódico', 'Tus semanas tienen horario fijo y se nota.', [pct(top3), 'de tus entrenos en tus 3 días de siempre']);
  return pick('En Construcción', 'Este año pusiste los cimientos. El que viene, a subir.', [`${inY.length}`, inY.length === 1 ? 'entreno en el año' : 'entrenos en el año']);
}
