import { Capacitor, registerPlugin } from '@capacitor/core';
import { storage } from './storage';
import { activePlan, suggestedRoutine, todayStatus, whenLabel } from './schedule';
import { RoutineTemplate } from '../types/gym';
import { weeklyStreak, prTimeline, startOfWeek, muscleLoad, MUSCLE_LABELS } from './stats';
import { getMascot } from './mascot';
import { mascotSvg } from '../components/Mascot/mascotSvg';
import { bodyViewSvg, levelForSets } from '../components/MuscleMap/bodyMapData';
import { MuscleGroup } from '../types/gym';

// Puente con el widget nativo de Android (IronWidgetPlugin.java en el proyecto android/)
interface IronWidgetPlugin {
  update(options: { data: string; images?: Record<string, string> }): Promise<void>;
  consumeAction(): Promise<{ action?: string }>;
  addListener(event: 'widgetAction', cb: (data: { action?: string }) => void): Promise<{ remove: () => void }>;
  saveFile(options: { name: string; data: string; mode: 'downloads' | 'share'; mimeType?: string; base64?: boolean }): Promise<{
    saved: 'downloads' | 'share' | 'gallery';
    name: string;
  }>;
}
const IronWidget = registerPlugin<IronWidgetPlugin>('IronWidget');

/** Guarda un archivo de texto desde el APK: en Descargas o con el menú de compartir */
export function saveTextFile(name: string, data: string, mode: 'downloads' | 'share', mimeType = 'application/json') {
  return IronWidget.saveFile({ name, data, mode, mimeType });
}

/** Guarda (en la galería) o comparte una imagen PNG en base64 desde el APK */
export function saveImageFile(name: string, dataUrl: string, mode: 'downloads' | 'share') {
  return IronWidget.saveFile({ name, data: dataUrl, mode, mimeType: 'image/png', base64: true });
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
    prs?: number;
  } | null;
  weekDays?: boolean[]; // días entrenados esta semana (lunes = 0)
  activeWorkoutTitle?: string | null; // entreno en curso
  lastPr?: { exerciseName: string; value: number; kind: string; date: number } | null;
  // Para que el widget sepa qué día es aunque no abras la app:
  syncedAt?: number; // ms de la última sincronización
  lastWorkoutTime?: number; // ms del último entreno
  weekStreak?: number; // semanas seguidas entrenando
  weekRoutines?: (WidgetRoutine | null)[]; // rutina sugerida de lunes (0) a domingo (6)
  // 2.2
  nextRoutine?: (WidgetRoutine & { minutes: number }) | null; // la misma que «Hoy toca» en la app
  trainedDays?: number[]; // días entrenados (inicio del día, ms) de las últimas 10 semanas
  active?: {
    title: string;
    startTime: number;
    doneSets: number;
    totalSets: number;
    next?: string;
    restEndsAt?: number;
  } | null;
  mascot?: { stage: number; name: string };
  muscles?: { missing: string };
  // 2.3: "Tu semana"
  planDays?: ((WidgetRoutine & { minutes: number }) | null)[] | null; // rutina de cada día (lunes = 0); null si no hay plan
  todayPlan?: { date: string; kind: 'train' | 'rest' | 'done'; next?: string; nextWhen?: string } | null;
}

const IMG_KEY = 'irontrack_widget_img_key';

/** Convierte un SVG en PNG (base64) con un canvas */
export function svgToPng(svg: string, w: number, h: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('sin canvas'));
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('svg'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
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
        prs: last.personalRecords?.length || 0,
      };
    }

    // «Hoy toca»: lo mismo que en la app (con "Tu semana" o rotando tus rutinas)
    const withMinutes = (r: RoutineTemplate) => {
      const base = buildRoutine(routines.indexOf(r))!;
      const minutes = Math.max(5, Math.round(r.exercises.reduce((t, e) => t + (e.targetSets || 3) * (45 + (e.restSeconds ?? 90)), 0) / 60 / 5) * 5);
      return { ...base, minutes };
    };
    const next = suggestedRoutine(routines, history);
    const nextRoutine = next ? withMinutes(next) : null;
    const plan = activePlan(routines);
    const planDays = plan ? plan.days.map((id) => {
      const r = id ? routines.find((x) => x.id === id) : undefined;
      return r ? withMinutes(r) : null;
    }) : null;
    const st = todayStatus(routines, history);
    const now = new Date();
    const todayPlan = st
      ? {
          date: `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`,
          kind: st.kind,
          next: st.kind === 'train' ? undefined : st.next?.routine.title,
          nextWhen: st.kind === 'train' || !st.next ? undefined : whenLabel(st.next),
        }
      : null;

    // Días entrenados (para el calendario del mes)
    const from = Date.now() - 70 * 86400000;
    const trainedDays = Array.from(
      new Set(
        history
          .filter((w) => (w.endTime || w.startTime) >= from)
          .map((w) => {
            const d = new Date(w.endTime || w.startTime);
            return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
          })
      )
    );

    // Entreno en curso y descanso
    const aw = storage.getActiveWorkout();
    let active: WidgetPayload['active'] = null;
    if (aw) {
      const all = aw.exercises.flatMap((e) => e.sets.map((st) => ({ e, st })));
      const pending = all.find((x) => !x.st.completed);
      let restEndsAt: number | undefined;
      try {
        const r = JSON.parse(localStorage.getItem('irontrack_rest_timer') || 'null');
        if (r?.endsAt > Date.now()) restEndsAt = r.endsAt;
      } catch {
        /* nada */
      }
      active = {
        title: aw.title || 'Entreno',
        startTime: aw.startTime,
        doneSets: all.filter((x) => x.st.completed).length,
        totalSets: all.length,
        next: pending ? `${pending.e.exercise.name} · ${pending.st.weight || 0} × ${pending.st.reps || 0}` : undefined,
        restEndsAt,
      };
    }

    // Mancuerna y músculos que faltan esta semana
    const m = getMascot(history);
    const load = muscleLoad(history, 'week');
    const missing = (Object.keys(MUSCLE_LABELS) as MuscleGroup[])
      .map((k) => ({ k, n: load.sets[k] || 0 }))
      .filter((x) => x.n < 10)
      .sort((a, b) => a.n - b.n)
      .slice(0, 2)
      .map((x) => (MUSCLE_LABELS[x.k] || x.k).toLowerCase())
      .join(', ');

    return {
      nextRoutine,
      planDays,
      todayPlan,
      trainedDays,
      active,
      mascot: { stage: m.stage, name: m.name },
      muscles: { missing },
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
        const data = JSON.stringify(payload);
        this.widgetImages()
          .catch(() => undefined)
          .then((images) => IronWidget.update(images ? { data, images } : { data }))
          .then(() => {
            if (this.pendingImagesKey) localStorage.setItem(IMG_KEY, this.pendingImagesKey);
          })
          .catch(() => {
            // APK antiguo sin el widget instalado: no pasa nada
          });
      }
    } catch (e) {
      console.warn('Error syncing widget data:', e);
    }
    return payload;
  }

  private soonTimer: number | null = null;
  private pendingImagesKey: string | null = null;

  /** Para cambios seguidos (series, descanso): actualiza el widget como mucho cada 1,5 s */
  syncWidgetDataSoon() {
    if (this.soonTimer) window.clearTimeout(this.soonTimer);
    this.soonTimer = window.setTimeout(() => {
      this.soonTimer = null;
      this.syncWidgetData();
    }, 1500);
  }

  /**
   * Imágenes para los widgets (mancuerna con sus 3 ánimos y mapa muscular de la semana).
   * Solo se dibujan de nuevo si han cambiado.
   */
  private async widgetImages(): Promise<Record<string, string> | null> {
    const history = storage.getWorkoutHistory();
    const m = getMascot(history);
    const load = muscleLoad(history, 'week');
    const levels: Partial<Record<MuscleGroup, number>> = {};
    (Object.keys(MUSCLE_LABELS) as MuscleGroup[]).forEach((k) => (levels[k] = levelForSets(load.sets[k] || 0)));
    const key = `v1|${m.stage}|${JSON.stringify(levels)}`;
    if (localStorage.getItem(IMG_KEY) === key) {
      this.pendingImagesKey = null;
      return null;
    }
    const body = (lv: Partial<Record<MuscleGroup, number>>) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 424" width="420" height="424">${bodyViewSvg('front', lv)}${bodyViewSvg('back', lv).replace(
        '<svg ',
        '<svg x="220" '
      )}</svg>`;
    const images: Record<string, string> = {
      mascot_happy: await svgToPng(mascotSvg(m.stage, 'happy', 240), 240, 240),
      mascot_worried: await svgToPng(mascotSvg(m.stage, 'worried', 240), 240, 240),
      mascot_sleeping: await svgToPng(mascotSvg(m.stage, 'sleeping', 240), 240, 240),
      body_week: await svgToPng(body(levels), 315, 318),
      body_empty: await svgToPng(body({}), 315, 318),
    };
    this.pendingImagesKey = key;
    return images;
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
