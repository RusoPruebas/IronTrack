import { Capacitor, registerPlugin } from '@capacitor/core';
import { storage } from './storage';
import { RoutineTemplate } from '../types/gym';
import { weeklyStreak, prTimeline, startOfWeek } from './stats';

// Puente con el widget nativo de Android (IronWidgetPlugin.java en el proyecto android/)
interface IronWidgetPlugin {
  update(options: { data: string }): Promise<void>;
  consumeAction(): Promise<{ action?: string }>;
  addListener(event: 'widgetAction', cb: (data: { action?: string }) => void): Promise<{ remove: () => void }>;
  saveFile(options: { name: string; data: string; mode: 'downloads' | 'share'; mimeType?: string }): Promise<{
    saved: 'downloads' | 'share';
    name: string;
  }>;
}
const IronWidget = registerPlugin<IronWidgetPlugin>('IronWidget');

/** Guarda un archivo de texto desde el APK: en Descargas o con el menú de compartir */
export function saveTextFile(name: string, data: string, mode: 'downloads' | 'share') {
  return IronWidget.saveFile({ name, data, mode, mimeType: 'application/json' });
}

/**
 * Acciones lanzadas desde los widgets (p. ej. "start_today" = botón Empezar).
 * Llama a `handler` con la acción pendiente al abrir la app y cada vez que llegue una nueva.
 */
export function listenWidgetActions(handler: (action: string) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let sub: { remove: () => void } | null = null;
  const consume = () =>
    IronWidget.consumeAction()
      .then((r) => r?.action && handler(r.action))
      .catch(() => {});
  consume();
  IronWidget.addListener('widgetAction', (d) => d?.action && consume())
    .then((s) => (sub = s))
    .catch(() => {});
  return () => sub?.remove();
}

type WidgetRoutine = NonNullable<WidgetPayload['todayRoutine']>;

export interface WidgetPayload {
  lastUpdated: string;
  hasTrainedToday: boolean;
  streakDays: number;
  weeklyWorkouts: number;
  weeklyVolumeKg: number;
  todayRoutine: {
    id: string;
    title: string;
    folder: string;
    color: string;
    exercisesCount: number;
    exercises: {
      name: string;
      targetSets: number;
      defaultReps: number;
      previousWeight?: number;
      previousReps?: number;
    }[];
  } | null;
  lastWorkout: {
    title: string;
    dateFormatted: string;
    volumeKg: number;
    sets: number;
    durationMin?: number;
  } | null;
  weekDays?: boolean[]; // días entrenados esta semana (lunes = 0)
  activeWorkoutTitle?: string | null; // entreno en curso
  lastPr?: { exerciseName: string; value: number; kind: string; date: number } | null;
  // Para que el widget sepa qué día es aunque no abras la app:
  syncedAt?: number; // ms de la última sincronización
  lastWorkoutTime?: number; // ms del último entreno
  weekStreak?: number; // semanas seguidas entrenando
  weekRoutines?: (WidgetRoutine | null)[]; // rutina sugerida de lunes (0) a domingo (6)
}

export class WidgetBridgeService {
  private STORAGE_KEY = 'irontrack_widget_data';

  // Generate current widget payload
  generateWidgetPayload(): WidgetPayload {
    const routines = storage.getRoutines();
    const history = storage.getWorkoutHistory();
    const exercises = storage.getExercises();

    const hasTrainedToday = storage.hasTrainedToday();
    const streakDays = storage.getStreakDays();
    const weeklyWorkouts = storage.getWeeklyWorkoutCount();
    const weeklyVolumeKg = storage.getWeeklyVolumeKg();

    // Rutina sugerida para cada día de la semana (rotando tus rutinas)
    const buildRoutine = (dayIdx: number): WidgetRoutine | null => {
      if (routines.length === 0) return null;
      const routine: RoutineTemplate = routines[dayIdx % routines.length] || routines[0];
      return {
        id: routine.id,
        title: routine.title,
        folder: routine.folder || 'Mis Rutinas',
        color: routine.color || '#f59e0b',
        exercisesCount: routine.exercises.length,
        exercises: routine.exercises.slice(0, 5).map((re) => {
          const found = exercises.find((e) => e.id === re.exerciseId);
          const prev = storage.getPreviousPerformance(re.exerciseId);
          return {
            name: found ? found.name : 'Ejercicio',
            targetSets: re.targetSets,
            defaultReps: re.repsMax ?? re.defaultReps ?? 10,
            previousWeight: prev?.weight,
            previousReps: prev?.reps,
          };
        }),
      };
    };
    const weekRoutines = Array.from({ length: 7 }, (_, d) => buildRoutine(d));
    const todayIdx = (new Date().getDay() + 6) % 7; // lunes = 0
    const todayRoutineData = weekRoutines[todayIdx];

    let lastWorkoutData: WidgetPayload['lastWorkout'] = null;
    if (history.length > 0) {
      const last = history[0];
      const d = new Date(last.endTime || last.startTime);
      lastWorkoutData = {
        title: last.title,
        dateFormatted: d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }),
        volumeKg: last.totalVolumeKg || 0,
        sets: last.totalSets || 0,
        durationMin: Math.round((last.durationSeconds || 0) / 60),
      };
    }

    return {
      lastUpdated: new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
      hasTrainedToday,
      streakDays,
      weeklyWorkouts,
      weeklyVolumeKg,
      todayRoutine: todayRoutineData,
      lastWorkout: lastWorkoutData,
      syncedAt: Date.now(),
      lastWorkoutTime: history.length > 0 ? history[0].endTime || history[0].startTime : undefined,
      weekStreak: weeklyStreak(history),
      weekRoutines,
      weekDays: (() => {
        const ws = startOfWeek(Date.now());
        const days = Array(7).fill(false) as boolean[];
        history.forEach((w) => {
          const t = w.endTime || w.startTime;
          if (t >= ws) days[(new Date(t).getDay() + 6) % 7] = true;
        });
        return days;
      })(),
      activeWorkoutTitle: storage.getActiveWorkout()?.title || null,
      lastPr: (() => {
        const pr = prTimeline(history)[0];
        return pr && Date.now() - pr.date < 30 * 86400000
          ? { exerciseName: pr.exerciseName, value: pr.value, kind: pr.kind, date: pr.date }
          : null;
      })(),
    };
  }

  // Sync widget payload to localStorage and native storage
  syncWidgetData(): WidgetPayload | null {
    let payload: WidgetPayload;
    try {
      payload = this.generateWidgetPayload();
    } catch (e) {
      console.warn('No se pudieron preparar los datos del widget:', e);
      return null;
    }
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(payload));

      // En el APK: mandar los datos al widget de la pantalla de inicio
      if (Capacitor.isNativePlatform()) {
        IronWidget.update({ data: JSON.stringify(payload) }).catch(() => {
          // APK antiguo sin el widget instalado: no pasa nada
        });
      }
    } catch (e) {
      console.warn('Error syncing widget data:', e);
    }
    return payload;
  }

  // Get cached widget payload
  getWidgetData(): WidgetPayload {
    try {
      const str = localStorage.getItem(this.STORAGE_KEY);
      if (str) return JSON.parse(str);
    } catch {}
    return this.generateWidgetPayload();
  }
}

export const widgetBridge = new WidgetBridgeService();
