import { EquipmentType } from '../types/gym';

// ---------- Rango de repeticiones ----------

/** "8-12", "8 a 12", "10" → { min, max }. Devuelve null si no es válido. */
export function parseRepRange(text: string): { min: number; max: number } | null {
  const nums = (text.match(/\d+/g) || []).map((n) => parseInt(n, 10)).filter((n) => n > 0 && n <= 100);
  if (nums.length === 0) return null;
  if (nums.length === 1) return { min: nums[0], max: nums[0] };
  const [a, b] = nums;
  return { min: Math.min(a, b), max: Math.max(a, b) };
}

export function formatRepRange(min?: number, max?: number): string {
  if (!min && !max) return '';
  if (!min || !max || min === max) return String(min || max);
  return `${min}–${max}`;
}

// ---------- Sobrecarga progresiva ----------

export type Increments = Partial<Record<'barra' | 'mancuernas' | 'maquina' | 'polea' | 'kettlebell', number>>;

/** Lo típico en un gimnasio (si no has puesto los saltos del tuyo en Más › Saltos de peso) */
export function defaultIncrement(equipment: EquipmentType, currentWeight: number): number {
  switch (equipment) {
    case 'mancuernas':
      return currentWeight < 10 ? 1 : 2;
    case 'kettlebell':
      return 4;
    case 'maquina':
    case 'polea':
      return currentWeight < 20 ? 2.5 : 5;
    case 'barra':
    case 'smith':
    default:
      return 2.5;
  }
}

/** Cuánto subir según el material y los saltos de tu gimnasio */
export function weightIncrement(equipment: EquipmentType, currentWeight: number, increments?: Increments): number {
  const key = equipment === 'smith' ? 'barra' : equipment;
  const custom = increments?.[key as keyof Increments];
  return custom && custom > 0 ? custom : defaultIncrement(equipment, currentWeight);
}

export interface ProgressionSuggestion {
  /**
   * increase: subir peso · reps: mismo peso, sumar reps · hold: mantener
   * deload: semana de descarga (estancado) · decrease: bajar un poco (fallos seguidos)
   * comeback: vuelves tras un parón
   */
  kind: 'increase' | 'reps' | 'hold' | 'deload' | 'decrease' | 'comeback';
  /** Peso sugerido para las series que quedan (si hay que cambiarlo) */
  weight?: number;
  /** Reps con las que empezar */
  reps?: number;
  title: string;
  detail: string;
}

type PrevSet = { weight: number; reps: number; type?: string; rir?: number };
export interface PrevSession {
  date: number;
  sets: PrevSet[];
}

const DAY = 86400000;
const fmt = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
const roundTo = (x: number, step: number) => Math.round(x / step) * step;
const clean = (x: number) => Math.round(x * 100) / 100;
/** El siguiente peso que existe por encima (múltiplo del salto) */
const up = (w: number, step: number, times = 1) => clean(Math.ceil((w + 1e-6) / step) * step + step * (times - 1));
/** El peso que existe justo por debajo */
const down = (w: number, step: number) => clean(Math.max(step, Math.floor((w - 1e-6) / step) * step));
const working = (sets: PrevSet[]) => sets.filter((s) => s.type !== 'calentamiento' && s.reps > 0);

/**
 * Doble progresión mirando tus últimas sesiones:
 *  - Con el mismo peso vas sumando reps hasta el tope del rango en todas las series; entonces subes.
 *  - Si llevas 3 sesiones con el mismo peso sin sumar reps: semana de descarga (−10 %).
 *  - Si fallas el mínimo dos veces seguidas: baja un salto y consolida.
 *  - Si vuelves tras 2 semanas o más sin hacerlo: empieza más suave.
 *  - Si las reps caen mucho entre series, no te manda subir.
 */
export function getProgressionSuggestion(params: {
  equipment: EquipmentType;
  /** La última sesión (compatibilidad) */
  prevSets?: PrevSet[];
  /** Las últimas sesiones, la más reciente primero */
  sessions?: PrevSession[];
  repsMin?: number;
  repsMax?: number;
  increments?: Increments;
  now?: number;
}): ProgressionSuggestion | null {
  const { equipment, repsMin, repsMax, increments } = params;
  const now = params.now ?? Date.now();
  const sessions: PrevSession[] = params.sessions?.length
    ? params.sessions
    : params.prevSets?.length
      ? [{ date: now, sets: params.prevSets }]
      : [];
  const top = repsMax ?? repsMin;
  if (!top || sessions.length === 0) return null;
  const bottom = repsMin ?? top;
  // Con un objetivo fijo (p. ej. 10), quedarse a 1 rep no cuenta como fallar
  const failAt = bottom === top ? Math.max(1, top - 1) : bottom;

  const last = working(sessions[0].sets);
  if (last.length === 0) return null;
  const bodyweight = equipment === 'peso_corporal' || last.every((s) => s.weight <= 0);
  const daysOff = Math.floor((now - sessions[0].date) / DAY);

  // 1) Vuelves tras un parón
  if (daysOff >= 14) {
    const weeks = Math.floor(daysOff / 7);
    if (bodyweight) {
      const maxReps = Math.max(...last.map((s) => s.reps));
      const start = Math.max(1, maxReps - 2);
      return {
        kind: 'comeback',
        title: `Vuelves tras ${weeks} semanas`,
        detail: `Empieza con 2 reps menos que la última vez (PC × ${start}) y ve subiendo.`,
      };
    }
    const topW = Math.max(...last.map((s) => s.weight));
    const step = weightIncrement(equipment, topW, increments);
    const pct = daysOff >= 28 ? 0.85 : 0.9;
    const w = Math.max(step, Math.min(topW - step, roundTo(topW * pct, step)));
    return {
      kind: 'comeback',
      weight: w,
      reps: bottom,
      title: `Vuelves tras ${weeks} semanas: empieza con ${fmt(w)} kg`,
      detail: `Un ${Math.round((1 - pct) * 100)} % menos que la última vez (${fmt(topW)} kg) para coger el ritmo. Si te sale fácil, la próxima vuelves a subir.`,
    };
  }

  // 2) Peso corporal: se progresa con repeticiones
  if (bodyweight) {
    const minReps = Math.min(...last.map((s) => s.reps));
    if (minReps >= top) {
      return {
        kind: 'reps',
        title: 'Toca subir la dificultad',
        detail: `La última vez hiciste ${top}+ reps en todas las series. Añade lastre o una variante más difícil.`,
      };
    }
    return {
      kind: 'reps',
      title: 'Intenta sumar 1 rep por serie',
      detail: `Objetivo: llegar a ${top} reps en todas las series.`,
    };
  }

  const topWeight = Math.max(...last.map((s) => s.weight));
  const atTop = last.filter((s) => s.weight === topWeight);
  const allAtTop = atTop.every((s) => s.reps >= top);
  const failedBottom = atTop.some((s) => s.reps < failAt);
  const rirs = atTop.map((s) => s.rir).filter((r): r is number => typeof r === 'number');
  const minRir = rirs.length === atTop.length && rirs.length > 0 ? Math.min(...rirs) : null;
  const step = weightIncrement(equipment, topWeight, increments);
  const repsList = atTop.map((s) => s.reps).join('·');

  // Sesiones recientes (máx. 6 semanas) con su peso tope y las reps hechas con él
  const recent = sessions
    .filter((ss) => now - ss.date <= 42 * DAY)
    .map((ss) => {
      const w = working(ss.sets);
      const tw = w.length ? Math.max(...w.map((x) => x.weight)) : 0;
      const at = w.filter((x) => x.weight === tw);
      return { tw, total: at.reduce((t, x) => t + x.reps, 0), failed: at.some((x) => x.reps < failAt), allTop: at.length > 0 && at.every((x) => x.reps >= top) };
    });

  if (allAtTop) {
    const big = minRir !== null && minRir >= 3;
    const next = up(topWeight, step, big ? 2 : 1);
    return {
      kind: 'increase',
      weight: next,
      reps: bottom,
      title: `Sube a ${fmt(next)} kg`,
      detail: big
        ? `Llegaste a ${top} reps con ${fmt(topWeight)} kg y aún te sobraban ${minRir}+ (RIR). Puedes dar un salto mayor.`
        : `Hiciste ${repsList} con ${fmt(topWeight)} kg: llegaste a ${top} en todas las series. Empieza con ${bottom} reps.`,
    };
  }

  // 3) Estancado: 3 sesiones seguidas con el mismo peso sin sumar reps
  if (recent.length >= 3) {
    const [a, b, c] = recent;
    const missing = atTop.reduce((t, x) => t + Math.max(0, top - x.reps), 0);
    if (a.tw === topWeight && b.tw === topWeight && c.tw === topWeight && a.total <= c.total && !a.allTop && missing >= 2) {
      const w = Math.max(step, Math.min(topWeight - step, roundTo(topWeight * 0.9, step)));
      return {
        kind: 'deload',
        weight: w,
        reps: top,
        title: `Semana de descarga: baja a ${fmt(w)} kg`,
        detail: `Llevas 3 sesiones con ${fmt(topWeight)} kg sin sumar repeticiones (${repsList}). Una semana más suave y la próxima vuelves a ${fmt(topWeight)} kg con más fuerza.`,
      };
    }
  }

  // 4) Fallos seguidos: no llegas al mínimo dos veces con el mismo peso
  if (failedBottom && recent.length >= 2 && recent[1].tw === topWeight && recent[1].failed) {
    const w = down(topWeight, step);
    return {
      kind: 'decrease',
      weight: w,
      reps: bottom,
      title: `Baja a ${fmt(w)} kg y consolida`,
      detail: `Las dos últimas veces no llegaste a ${bottom} reps con ${fmt(topWeight)} kg (${repsList}). Con un salto menos harás el rango completo y subirás antes.`,
    };
  }

  // 5) Caída grande entre series: la primera llega y las demás se hunden
  const firstReps = atTop[0]?.reps ?? 0;
  const lastReps = atTop[atTop.length - 1]?.reps ?? 0;
  if (atTop.length >= 3 && firstReps >= top && lastReps < failAt) {
    return {
      kind: 'hold',
      title: `Mantén ${fmt(topWeight)} kg`,
      detail: `Bajas mucho de la primera a la última serie (${repsList}). Descansa un poco más entre series antes de pensar en subir.`,
    };
  }

  // No llegaste al tope pero te sobraban muchas: el peso se te queda corto
  if (!failedBottom && minRir !== null && minRir >= 3) {
    const next = up(topWeight, step);
    return {
      kind: 'increase',
      weight: next,
      reps: bottom,
      title: `Sube a ${fmt(next)} kg`,
      detail: `Con ${fmt(topWeight)} kg te sobraban ${minRir}+ reps (RIR) en todas las series: el peso se te queda corto.`,
    };
  }
  if (failedBottom) {
    return {
      kind: 'hold',
      title: `Mantén ${fmt(topWeight)} kg`,
      detail: `La última vez no llegaste a ${bottom} reps en alguna serie (${repsList}). Consolida el peso antes de subir.`,
    };
  }

  return {
    kind: 'reps',
    title: `Mantén ${fmt(topWeight)} kg y suma reps`,
    detail:
      minRir === 0
        ? `Llegaste al fallo (RIR 0). Mantén el peso y busca ${top} reps en todas las series.`
        : `Hiciste ${repsList}. Cuando hagas ${top} en todas las series, toca subir peso.`,
  };
}
