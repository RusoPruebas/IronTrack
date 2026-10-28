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

/** Cuánto subir según el material (lo típico en un gimnasio) */
export function weightIncrement(equipment: EquipmentType, currentWeight: number): number {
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

export interface ProgressionSuggestion {
  kind: 'increase' | 'reps' | 'hold';
  /** Peso sugerido (solo si kind = increase) */
  weight?: number;
  /** Reps con las que empezar con el peso nuevo */
  reps?: number;
  title: string;
  detail: string;
}

/**
 * Doble progresión: con el mismo peso vas sumando reps hasta llegar al tope
 * del rango en todas las series; entonces subes peso y vuelves al mínimo.
 */
export function getProgressionSuggestion(params: {
  equipment: EquipmentType;
  prevSets: { weight: number; reps: number; type?: string; rir?: number }[];
  repsMin?: number;
  repsMax?: number;
}): ProgressionSuggestion | null {
  const { equipment, prevSets, repsMin, repsMax } = params;
  const top = repsMax ?? repsMin;
  if (!top) return null;
  const bottom = repsMin ?? top;

  const working = prevSets.filter((s) => s.type !== 'calentamiento' && s.reps > 0);
  if (working.length === 0) return null;

  const fmt = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

  // Peso corporal: se progresa con repeticiones
  if (equipment === 'peso_corporal' || working.every((s) => s.weight <= 0)) {
    const minReps = Math.min(...working.map((s) => s.reps));
    if (minReps >= top) {
      return {
        kind: 'reps',
        title: 'Toca subir la dificultad',
        detail: `La última vez hiciste ${top}+ reps en todas las series. Añade lastre o una variante más difícil.`,
      };
    }
    return {
      kind: 'reps',
      title: `Intenta sumar 1 rep por serie`,
      detail: `Objetivo: llegar a ${top} reps en todas las series.`,
    };
  }

  const topWeight = Math.max(...working.map((s) => s.weight));
  const atTopWeight = working.filter((s) => s.weight === topWeight);
  const allAtTop = atTopWeight.every((s) => s.reps >= top);

  // Reps en reserva (RIR) de las series con el peso más alto, si las apuntaste
  const rirs = atTopWeight.map((s) => s.rir).filter((r): r is number => typeof r === 'number');
  const minRir = rirs.length === atTopWeight.length && rirs.length > 0 ? Math.min(...rirs) : null;
  const step = weightIncrement(equipment, topWeight);

  if (allAtTop) {
    // Si aún te sobraban 3 o más reps en todas las series, el salto puede ser doble
    const big = minRir !== null && minRir >= 3;
    const next = topWeight + step * (big ? 2 : 1);
    return {
      kind: 'increase',
      weight: next,
      reps: bottom,
      title: `Sube a ${fmt(next)} kg`,
      detail: big
        ? `Llegaste a ${top} reps con ${fmt(topWeight)} kg y aún te sobraban ${minRir}+ (RIR). Puedes dar un salto mayor.`
        : `La última vez llegaste a ${top} reps con ${fmt(topWeight)} kg en todas las series. Empieza con ${bottom} reps.`,
    };
  }

  const failedBottom = atTopWeight.some((s) => s.reps < bottom);

  // No llegaste al tope de reps pero te sobraban muchas: el peso se te queda corto
  if (!failedBottom && minRir !== null && minRir >= 3) {
    const next = topWeight + step;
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
      detail: `La última vez no llegaste a ${bottom} reps en alguna serie. Consolida el peso antes de subir.`,
    };
  }

  return {
    kind: 'reps',
    title: `Mantén ${fmt(topWeight)} kg y suma reps`,
    detail:
      minRir === 0
        ? `Llegaste al fallo (RIR 0). Mantén el peso y busca ${top} reps en todas las series.`
        : `Cuando hagas ${top} reps en todas las series, toca subir peso.`,
  };
}
