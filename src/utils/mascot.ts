import { CompletedWorkout } from '../types/gym';
import { MascotMood, MASCOT_STAGES, stageForWeeks } from '../components/Mascot/mascotSvg';
import { startOfWeek, weeklyStreak } from './stats';

const KEY = 'irontrack_mascot';

interface Saved {
  stage: number;
  streak: number;
}

export interface MascotState {
  stage: number;
  name: string;
  mood: MascotMood;
  streak: number;
  trainedThisWeek: boolean;
  /** Fase siguiente y semanas que faltan (null si ya es leyenda) */
  next: { name: string; weeksLeft: number } | null;
  message: string;
}

const read = (): Saved | null => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};
const write = (s: Saved) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* sin almacenamiento */
  }
};

/** Ánimo: contenta si ya entrenó esta semana; preocupada desde el jueves si no; dormida sin racha */
export function moodFor(streak: number, trainedThisWeek: boolean, now = new Date()): MascotMood {
  if (trainedThisWeek) return 'happy';
  if (streak === 0) return 'sleeping';
  const weekday = (now.getDay() + 6) % 7; // lunes = 0
  return weekday >= 3 ? 'worried' : 'happy';
}

/**
 * Estado de tu mancuerna. Si se pierde la racha, baja como mucho 2 fases
 * en vez de volver a la primera; luego vuelve a subir al ritmo de la racha.
 */
export function getMascot(history: CompletedWorkout[]): MascotState {
  const streak = weeklyStreak(history);
  const monday = startOfWeek(Date.now());
  const trainedThisWeek = history.some((w) => (w.endTime || w.startTime) >= monday);
  const target = stageForWeeks(streak);
  const saved = read();
  let stage = target;
  if (saved) {
    if (target >= saved.stage) stage = target;
    else if (streak < saved.streak) stage = Math.max(target, saved.stage - 2); // se ha roto la racha
    else stage = saved.stage; // aún no ha recuperado el nivel que tenía
  }
  if (!saved || saved.stage !== stage || saved.streak !== streak) write({ stage, streak });

  const mood = moodFor(streak, trainedThisWeek);
  const nextStage = MASCOT_STAGES[stage + 1];
  const next = nextStage ? { name: nextStage.name, weeksLeft: Math.max(1, nextStage.weeks - streak) } : null;
  const message =
    mood === 'sleeping'
      ? 'Entrena esta semana para despertarla'
      : mood === 'worried'
      ? 'Esta semana aún no has entrenado'
      : trainedThisWeek
      ? 'Semana cumplida'
      : 'Entrena esta semana para seguir la racha';
  return { stage, name: MASCOT_STAGES[stage].name, mood, streak, trainedThisWeek, next, message };
}

/** Mancuerna de un amigo (sin memoria: solo con su racha y su último entreno) */
export function friendMascot(streakWeeks: number | undefined, lastWorkoutAt: string | number | null | undefined) {
  const streak = streakWeeks || 0;
  const last = lastWorkoutAt ? new Date(lastWorkoutAt).getTime() : 0;
  const trained = last >= startOfWeek(Date.now());
  const stage = stageForWeeks(streak);
  return { stage, name: MASCOT_STAGES[stage].name, mood: moodFor(streak, trained), streak };
}
