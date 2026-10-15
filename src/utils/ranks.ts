import { Gender, StrengthRankResult, StrengthRankTier, PersonalRecord, CompletedWorkout } from '../types/gym';
import { calculate1RM } from './calculator';

export interface LiftBenchmark {
  id: string;
  name: string;
  category: string;
  defaultExerciseId: string;
  multipliers: {
    male: {
      principiante: number;
      intermedio: number;
      avanzado: number;
      elite: number;
      titan: number;
    };
    female: {
      principiante: number;
      intermedio: number;
      avanzado: number;
      elite: number;
      titan: number;
    };
  };
}

export const LIFT_BENCHMARKS: LiftBenchmark[] = [
  {
    id: 'bench_press',
    name: 'Press de Banca Plano',
    category: 'pecho',
    defaultExerciseId: 'ex_bench_press_barbell',
    multipliers: {
      male: { principiante: 0.65, intermedio: 1.0, avanzado: 1.35, elite: 1.75, titan: 2.1 },
      female: { principiante: 0.4, intermedio: 0.65, avanzado: 0.95, elite: 1.25, titan: 1.55 },
    },
  },
  {
    id: 'back_squat',
    name: 'Sentadilla Trasera',
    category: 'cuadriceps',
    defaultExerciseId: 'ex_barbell_back_squat',
    multipliers: {
      male: { principiante: 0.85, intermedio: 1.35, avanzado: 1.8, elite: 2.3, titan: 2.75 },
      female: { principiante: 0.6, intermedio: 1.0, avanzado: 1.4, elite: 1.85, titan: 2.25 },
    },
  },
  {
    id: 'deadlift',
    name: 'Peso Muerto',
    category: 'espalda',
    defaultExerciseId: 'ex_deadlift_conventional',
    multipliers: {
      male: { principiante: 1.1, intermedio: 1.6, avanzado: 2.15, elite: 2.7, titan: 3.2 },
      female: { principiante: 0.8, intermedio: 1.25, avanzado: 1.7, elite: 2.2, titan: 2.7 },
    },
  },
  {
    id: 'overhead_press',
    name: 'Press Militar',
    category: 'hombros',
    defaultExerciseId: 'ex_overhead_press_barbell',
    multipliers: {
      male: { principiante: 0.45, intermedio: 0.65, avanzado: 0.9, elite: 1.15, titan: 1.35 },
      female: { principiante: 0.3, intermedio: 0.45, avanzado: 0.65, elite: 0.85, titan: 1.05 },
    },
  },
  {
    id: 'barbell_row',
    name: 'Remo con Barra',
    category: 'espalda',
    defaultExerciseId: 'ex_barbell_bent_over_row',
    multipliers: {
      male: { principiante: 0.55, intermedio: 0.85, avanzado: 1.15, elite: 1.45, titan: 1.75 },
      female: { principiante: 0.4, intermedio: 0.6, avanzado: 0.85, elite: 1.1, titan: 1.35 },
    },
  },
];

export const TIER_CONFIG: Record<
  StrengthRankTier,
  { name: string; badge: string; color: string; textColor: string; minPercentile: string }
> = {
  principiante: {
    name: 'Principiante',
    badge: '🥉',
    color: 'from-amber-700/30 to-amber-900/30 border-amber-700/50',
    textColor: 'text-amber-500',
    minPercentile: 'Top 100%',
  },
  intermedio: {
    name: 'Intermedio',
    badge: '🥈',
    color: 'from-slate-400/20 to-slate-600/20 border-slate-400/50',
    textColor: 'text-slate-200',
    minPercentile: 'Top 50%',
  },
  avanzado: {
    name: 'Avanzado',
    badge: '🥇',
    color: 'from-amber-400/20 to-amber-600/20 border-amber-400/60',
    textColor: 'text-amber-400',
    minPercentile: 'Top 20%',
  },
  elite: {
    name: 'Élite',
    badge: '💎',
    color: 'from-cyan-500/20 to-blue-600/20 border-cyan-400/60',
    textColor: 'text-cyan-400',
    minPercentile: 'Top 5%',
  },
  titan: {
    name: 'Titán / Leyenda',
    badge: '👑',
    color: 'from-purple-500/20 to-rose-600/20 border-purple-400/70',
    textColor: 'text-purple-300',
    minPercentile: 'Top 1%',
  },
};

export function calculateExerciseRank(
  weight: number,
  reps: number,
  benchmark: LiftBenchmark,
  bodyWeight: number,
  gender: Gender = 'male'
): StrengthRankResult {
  const effectiveBw = Math.max(35, bodyWeight || 75);
  const est1rm = reps === 1 ? weight : Math.round(weight * (1 + reps / 30));
  const mult = est1rm > 0 ? Number((est1rm / effectiveBw).toFixed(2)) : 0;

  const m = benchmark.multipliers[gender];

  const tiers: { tier: StrengthRankTier; thresholdMult: number }[] = [
    { tier: 'principiante', thresholdMult: m.principiante },
    { tier: 'intermedio', thresholdMult: m.intermedio },
    { tier: 'avanzado', thresholdMult: m.avanzado },
    { tier: 'elite', thresholdMult: m.elite },
    { tier: 'titan', thresholdMult: m.titan },
  ];

  let currentTier: StrengthRankTier = 'principiante';
  let nextTier: { tier: StrengthRankTier; thresholdMult: number } | null = tiers[1];
  let currentTierMin = 0;

  for (let i = tiers.length - 1; i >= 0; i--) {
    if (mult >= tiers[i].thresholdMult) {
      currentTier = tiers[i].tier;
      currentTierMin = tiers[i].thresholdMult;
      nextTier = i < tiers.length - 1 ? tiers[i + 1] : null;
      break;
    }
  }

  if (mult < tiers[0].thresholdMult) {
    currentTier = 'principiante';
    currentTierMin = 0;
    nextTier = tiers[0];
  }

  const cfg = TIER_CONFIG[currentTier];

  let progressPercent = 100;
  let nextTierName: string | undefined;
  let nextTierWeight: number | undefined;
  let neededKgForNext = 0;

  if (nextTier) {
    nextTierName = TIER_CONFIG[nextTier.tier].name;
    nextTierWeight = Math.round(nextTier.thresholdMult * effectiveBw);
    neededKgForNext = Math.max(0, Math.round(nextTierWeight - est1rm));

    const span = nextTier.thresholdMult - currentTierMin;
    const progress = mult - currentTierMin;
    progressPercent = Math.min(100, Math.max(0, Math.round((progress / span) * 100)));
  }

  return {
    tier: currentTier,
    tierName: cfg.name,
    color: cfg.color,
    textColor: cfg.textColor,
    badge: cfg.badge,
    current1RM: est1rm,
    multiplier: mult,
    nextTierName,
    nextTierWeight,
    progressPercent,
    neededKgForNext,
  };
}

export interface UserXPDetails {
  totalXP: number;
  level: number;
  levelTitle: string;
  currentLevelXP: number;
  nextLevelXP: number;
  levelProgressPercent: number;
  breakdown: {
    workoutsXP: number;
    setsXP: number;
    prsXP: number;
    volumeXP: number;
  };
}

export function calculateUserXP(
  history: CompletedWorkout[],
  prs: Record<string, PersonalRecord>
): UserXPDetails {
  const workoutsCount = history.length;
  const setsCount = history.reduce((sum, w) => sum + w.totalSets, 0);
  const prsCount = Object.keys(prs).length;
  const volumeTotalKg = history.reduce((sum, w) => sum + w.totalVolumeKg, 0);

  const workoutsXP = workoutsCount * 75;
  const setsXP = setsCount * 10;
  const prsXP = prsCount * 150;
  const volumeXP = Math.floor(volumeTotalKg / 100);

  const totalXP = workoutsXP + setsXP + prsXP + volumeXP;

  // Level formula: Level = Math.floor(Math.sqrt(totalXP / 60)) + 1
  const level = Math.min(100, Math.max(1, Math.floor(Math.sqrt(totalXP / 60)) + 1));

  // XP needed for current level & next level
  const currentLevelBaseXP = Math.round(Math.pow(level - 1, 2) * 60);
  const nextLevelBaseXP = Math.round(Math.pow(level, 2) * 60);
  const xpInLevel = Math.max(0, totalXP - currentLevelBaseXP);
  const xpNeededForLevel = Math.max(1, nextLevelBaseXP - currentLevelBaseXP);
  const levelProgressPercent = Math.min(100, Math.max(0, Math.round((xpInLevel / xpNeededForLevel) * 100)));

  let levelTitle = 'Novato del Hierro';
  if (level >= 85) levelTitle = 'Leyenda Inmortal';
  else if (level >= 70) levelTitle = 'Titán de Oro';
  else if (level >= 50) levelTitle = 'Coloso Inquebrantable';
  else if (level >= 35) levelTitle = 'Maestro del Hierro';
  else if (level >= 20) levelTitle = 'Fuerza Bruta';
  else if (level >= 10) levelTitle = 'Guerrero de Acero';
  else if (level >= 5) levelTitle = 'Levantador Promesa';

  return {
    totalXP,
    level,
    levelTitle,
    currentLevelXP: totalXP,
    nextLevelXP: nextLevelBaseXP,
    levelProgressPercent,
    breakdown: {
      workoutsXP,
      setsXP,
      prsXP,
      volumeXP,
    },
  };
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlocked: boolean;
  progressText?: string;
}

export function evaluateAchievements(
  history: CompletedWorkout[],
  prs: Record<string, PersonalRecord>,
  bodyWeight: number
): AchievementBadge[] {
  const bw = Math.max(40, bodyWeight || 75);
  const totalVolume = history.reduce((sum, w) => sum + w.totalVolumeKg, 0);
  const prCount = Object.keys(prs).length;

  const benchPr = prs['ex_bench_press_barbell']?.maxWeight || 0;
  const squatPr = prs['ex_barbell_back_squat']?.maxWeight || 0;
  const deadliftPr = prs['ex_deadlift_conventional']?.maxWeight || 0;

  return [
    {
      id: 'first_step',
      title: 'Bautismo de Fuego',
      description: 'Completa tu primer entrenamiento en la app.',
      icon: '🔥',
      unlocked: history.length >= 1,
      progressText: `${Math.min(1, history.length)}/1`,
    },
    {
      id: 'discipline_10',
      title: 'Hábito Forjado',
      description: 'Completa 10 entrenamientos registrados.',
      icon: '🛡️',
      unlocked: history.length >= 10,
      progressText: `${history.length}/10`,
    },
    {
      id: 'bench_100',
      title: 'Club de los 100 kg en Banca',
      description: 'Levanta 100 kg o más en Press de Banca Plano.',
      icon: '🏋️‍♂️',
      unlocked: benchPr >= 100,
      progressText: `${benchPr}/100 kg`,
    },
    {
      id: 'squat_double_bw',
      title: 'Sentadilla 2× Peso Corporal',
      description: `Sentadilla de al menos ${(bw * 2).toFixed(0)} kg (2x tus ${bw} kg).`,
      icon: '⚡',
      unlocked: squatPr >= bw * 2,
      progressText: `${squatPr}/${(bw * 2).toFixed(0)} kg`,
    },
    {
      id: 'deadlift_triple_bw',
      title: 'Peso Muerto Titánico',
      description: `Peso muerto de al menos ${(bw * 2.5).toFixed(0)} kg (2.5x tu peso).`,
      icon: '👑',
      unlocked: deadliftPr >= bw * 2.5,
      progressText: `${deadliftPr}/${(bw * 2.5).toFixed(0)} kg`,
    },
    {
      id: 'pr_hunter',
      title: 'Cazador de Récords',
      description: 'Supera 5 récords personales distintos.',
      icon: '🎯',
      unlocked: prCount >= 5,
      progressText: `${prCount}/5 PRs`,
    },
    {
      id: 'volume_colossus',
      title: 'Coloso del Volumen',
      description: 'Acumula más de 50,000 kg de tonelaje total.',
      icon: '🌋',
      unlocked: totalVolume >= 50000,
      progressText: `${Math.round(totalVolume).toLocaleString()} / 50,000 kg`,
    },
  ];
}
