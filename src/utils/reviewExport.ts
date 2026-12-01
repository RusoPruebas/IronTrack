import { typesSummary } from './setTypes';
import { CompletedWorkout, RoutineTemplate, WorkoutSet } from '../types/gym';
import { storage } from './storage';
import { formatRepRange } from './progression';
import { e1rm, MUSCLE_LABELS, weeklySetsByMuscle } from './stats';
import { supersetLabels } from './supersets';

/** Respuestas de "Sobre mí" (se recuerdan para la próxima vez) */
export interface ReviewAbout {
  goal: string;
  days: number;
  minutes: string;
  injuries: string;
  age: string;
}

export interface ReviewOptions {
  about: ReviewAbout;
  /** 'all' o el id de una rutina */
  scope: string;
  /** Meses hacia atrás */
  months: 1 | 3 | 6;
  /** Incluir las instrucciones para la IA */
  forAI: boolean;
}

const ABOUT_KEY = 'irontrack_review_about';
export const DEFAULT_ABOUT: ReviewAbout = { goal: 'Ganar músculo', days: 4, minutes: '60-75 min', injuries: '', age: '' };

export function loadAbout(): ReviewAbout {
  try {
    const raw = localStorage.getItem(ABOUT_KEY);
    return raw ? { ...DEFAULT_ABOUT, ...JSON.parse(raw) } : DEFAULT_ABOUT;
  } catch {
    return DEFAULT_ABOUT;
  }
}
export function saveAbout(a: ReviewAbout) {
  try {
    localStorage.setItem(ABOUT_KEY, JSON.stringify(a));
  } catch {
    /* sin almacenamiento: no pasa nada */
  }
}

const DAY = 86400000;
const fmtKg = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));
const fmtDate = (t: number) => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '');
const typeMark = (s: WorkoutSet) => (s.type === 'calentamiento' ? 'C ' : s.type === 'dropset' ? 'D ' : s.type === 'fallo' ? 'F ' : '');
const rirOf = (s: WorkoutSet) => s.rir ?? (typeof s.rpe === 'number' ? Math.max(0, Math.round(10 - s.rpe)) : undefined);
const setText = (s: WorkoutSet) => {
  const r = rirOf(s);
  const w = s.weight > 0 ? fmtKg(s.weight) : 'PC';
  return `${typeMark(s)}${w}×${s.reps}${r !== undefined ? ` (RIR ${r})` : ''}`;
};

function routineBlock(r: RoutineTemplate, names: Record<string, string>) {
  const ss = supersetLabels(r.exercises);
  const lines = [`${r.title}${r.folder ? ` (${r.folder})` : ''}`];
  if (r.description) lines.push(`  Nota: ${r.description}`);
  r.exercises.forEach((e, i) => {
    const reps = formatRepRange(e.repsMin ?? e.defaultReps, e.repsMax ?? e.defaultReps) || String(e.defaultReps || 10);
    const extras: string[] = [];
    if (e.restSeconds) extras.push(`descanso ${e.restSeconds} s`);
    if (e.supersetId && ss[e.supersetId]) extras.push(`superserie ${ss[e.supersetId]}`);
    const cable = storage.getCableName(e.cableId);
    if (cable) extras.push(`polea: ${cable}`);
    lines.push(`  ${i + 1}. ${names[e.exerciseId] || 'Ejercicio personalizado'} — ${e.setTypes?.some((t) => t !== 'normal') ? `${typesSummary(e.setTypes, e.targetSets)} series` : e.targetSets} × ${reps}${extras.length ? ` · ${extras.join(' · ')}` : ''}`);
    if (e.notes) lines.push(`     Nota: ${e.notes}`);
  });
  return lines.join('\n');
}

export function buildReviewText(opts: ReviewOptions): string {
  const profile = storage.getUserProfile();
  const routines = storage.getRoutines();
  const allEx = storage.getExercises();
  const names: Record<string, string> = Object.fromEntries(allEx.map((e) => [e.id, e.name]));
  const from = Date.now() - opts.months * 30 * DAY;
  const history: CompletedWorkout[] = storage.getWorkoutHistory().filter((w) => (w.endTime || w.startTime) >= from);
  const chosen = opts.scope === 'all' ? routines : routines.filter((r) => r.id === opts.scope);
  const a = opts.about;

  // Ejercicios a detallar: los de la rutina elegida, o los más hechos del periodo
  let exerciseIds: string[];
  if (opts.scope !== 'all' && chosen[0]) {
    exerciseIds = Array.from(new Set(chosen[0].exercises.map((e) => e.exerciseId)));
  } else {
    const count: Record<string, number> = {};
    history.forEach((w) => w.exercises.forEach((e) => e.sets.some((s) => s.completed) && (count[e.exerciseId] = (count[e.exerciseId] || 0) + 1)));
    exerciseIds = Object.entries(count)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 15)
      .map(([id]) => id);
  }

  const out: string[] = [];

  if (opts.forAI) {
    out.push(
      'Actúa como un entrenador personal experto en fuerza e hipertrofia.',
      'Abajo tienes mis datos exportados de mi app de gimnasio (IronTrack).',
      'Analízalos y dame tu opinión sincera y concreta.',
      ''
    );
  } else {
    out.push('Resumen de mis entrenos (exportado desde IronTrack)', '');
  }

  out.push('SOBRE MÍ');
  out.push(
    `- Sexo: ${profile.gender === 'female' ? 'mujer' : 'hombre'} · Peso corporal: ${fmtKg(profile.bodyWeight)} kg${a.age.trim() ? ` · Edad: ${a.age.trim()}` : ''}`
  );
  out.push(`- Objetivo principal: ${a.goal}`);
  out.push(`- Días que puedo entrenar a la semana: ${a.days} · Tiempo por sesión: ${a.minutes}`);
  out.push(`- Lesiones o molestias: ${a.injuries.trim() || 'ninguna'}`);
  out.push('');

  out.push('CÓMO LEER LOS DATOS');
  out.push(
    '- "4 × 8-12" = 4 series de 8 a 12 repeticiones.',
    '- "80×8" = 80 kg por 8 repeticiones. En mancuernas, el peso es de cada mancuerna. "PC×12" = 12 repeticiones con mi peso corporal.',
    '- RIR = repeticiones que me quedaban en reserva (0 = al fallo). Puede faltar.',
    '- C = serie de calentamiento, D = drop set, F = al fallo.',
    '- Superserie = ejercicios seguidos sin descanso entre ellos.',
    '- 1RM estimado calculado con la fórmula de Epley.',
    ''
  );

  if (opts.forAI) {
    out.push(
      'QUÉ QUIERO QUE ANALICES',
      '1. La estructura: reparto de músculos, frecuencia por músculo, orden de ejercicios, volumen semanal (series por músculo) y descansos.',
      '2. Mi progresión: en qué ejercicios avanzo, en cuáles estoy estancado y por qué puede ser.',
      '3. Desequilibrios: músculos con poco o demasiado volumen, empuje vs. tirón, tren superior vs. inferior.',
      '4. Si los pesos y repeticiones tienen sentido para mi objetivo.',
      '',
      'CÓMO QUIERO LA RESPUESTA',
      '- Empieza con un resumen de 3-4 frases: qué hago bien y qué es lo más importante a cambiar.',
      '- Luego, como mucho 5 cambios concretos y priorizados (qué cambiar, por qué y cómo, con series, reps o ejercicios exactos).',
      '- Si propones una rutina nueva, ponla en el mismo formato que la mía.',
      '- Usa solo los datos que te doy; si te falta algo importante para opinar, pregúntamelo en vez de suponerlo.',
      '- No soy profesional de la salud: si ves algo que pueda causar lesión, avísame claramente.',
      ''
    );
  }

  out.push('MIS DATOS', `Periodo: últimos ${opts.months === 1 ? 'mes' : `${opts.months} meses`} (${fmtDate(from)} – ${fmtDate(Date.now())})`, '');

  // Rutinas
  out.push(opts.scope === 'all' ? 'MIS RUTINAS' : 'RUTINA');
  if (chosen.length === 0) out.push('(No tengo rutinas guardadas.)');
  chosen.forEach((r) => out.push(routineBlock(r, names), ''));
  if (chosen.length) out.push('');

  // Frecuencia
  const firstAt = history.reduce((m, w) => Math.min(m, w.endTime || w.startTime), Date.now());
  const weeks = Math.max(1, Math.round((Date.now() - Math.max(from, firstAt)) / (7 * DAY)));
  out.push('FRECUENCIA');
  out.push(`- ${history.length} entrenos en el periodo (≈${fmtKg(Math.round((history.length / weeks) * 10) / 10)} por semana).`);
  out.push('');

  // Últimas sesiones y evolución por ejercicio
  out.push('ÚLTIMAS SESIONES Y EVOLUCIÓN POR EJERCICIO');
  if (exerciseIds.length === 0) out.push('(Sin entrenos registrados en este periodo.)');
  exerciseIds.forEach((id) => {
    const sessions = history
      .map((w) => ({ w, e: w.exercises.find((e) => e.exerciseId === id) }))
      .filter((x) => x.e && x.e.sets.some((s) => s.completed));
    const name = names[id] || sessions[0]?.e?.exercise.name || 'Ejercicio';
    if (sessions.length === 0) {
      out.push(`${name}: sin registros en el periodo.`, '');
      return;
    }
    out.push(`${name}`);
    sessions.slice(0, 3).forEach(({ w, e }) => {
      const sets = e!.sets.filter((s) => s.completed);
      out.push(`  ${fmtDate(w.endTime || w.startTime)}: ${sets.map(setText).join(', ')}`);
    });
    // e1RM de la primera y la última sesión del periodo
    const best = (sets: WorkoutSet[]) =>
      Math.max(0, ...sets.filter((s) => s.completed && s.type !== 'calentamiento' && s.weight > 0).map((s) => e1rm(s.weight, s.reps)));
    const last = best(sessions[0].e!.sets);
    const first = best(sessions[sessions.length - 1].e!.sets);
    if (sessions.length >= 2 && first > 0 && last > 0) {
      const pct = ((last - first) / first) * 100;
      const trend = pct > 2.5 ? 'sube' : pct < -2.5 ? 'baja' : 'estancado';
      out.push(
        `  Evolución: 1RM estimado ${fmtKg(Math.round(first))} → ${fmtKg(Math.round(last))} kg (${pct >= 0 ? '+' : ''}${pct.toFixed(0)} %, ${trend}) en ${sessions.length} sesiones`
      );
    }
    out.push('');
  });

  // Récords
  const prs = Object.values(storage.getPersonalRecords())
    .filter((r) => r.maxWeight > 0)
    .sort((x, y) => y.estimatedOneRepMax - x.estimatedOneRepMax)
    .slice(0, 10);
  if (prs.length) {
    out.push('RÉCORDS');
    prs.forEach((r) => out.push(`- ${names[r.exerciseId] || r.exerciseId}: ${fmtKg(r.maxWeight)} kg × ${r.maxWeightReps} (1RM est. ${fmtKg(Math.round(r.estimatedOneRepMax))} kg)`));
    out.push('');
  }

  // Series por músculo
  const perMuscle = weeklySetsByMuscle(storage.getWorkoutHistory(), from).filter((m) => MUSCLE_LABELS[m.muscle]);
  out.push('SERIES POR SEMANA DE CADA MÚSCULO (media del periodo, sin calentamientos)');
  perMuscle.forEach((m) => out.push(`- ${m.label}: ${fmtKg(m.perWeek)}`));

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
