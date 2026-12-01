import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { NOTIFICATION_PHRASES, MASCOT_PHRASES, NotificationPhrase } from '../data/notificationPhrases';
import { activePlan, routineForDate, startOfWeek, todayStatus, weekdayIndex } from './schedule';
import { getMascot } from './mascot';

const DAILY_REMINDER_ID = 1001;
const REST_END_ID = 2001;
import { storage } from './storage';
import { sound } from './sound';

// Las frases están en src/data/notificationPhrases.ts
export { NOTIFICATION_PHRASES };

const DAILY_DAYS_AHEAD = 14; // se programan los próximos 14 días, cada uno con su frase
const PHRASE_SEED_KEY = 'irontrack_phrase_seed';

// Generador aleatorio con semilla (para que cada día tenga siempre la misma frase asignada)
function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getPhraseSeed(): number {
  try {
    const saved = localStorage.getItem(PHRASE_SEED_KEY);
    if (saved) return parseInt(saved, 10);
    const seed = Math.floor(Math.random() * 2 ** 31);
    localStorage.setItem(PHRASE_SEED_KEY, String(seed));
    return seed;
  } catch {
    return 12345;
  }
}

/**
 * Frase para un día concreto: las frases se barajan y se recorren todas
 * antes de repetir ninguna; en cada vuelta se vuelven a barajar.
 */
function shuffledOrder(n: number, cycle: number): number[] {
  const rand = mulberry32(getPhraseSeed() + cycle * 7919);
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const k = Math.floor(rand() * (i + 1));
    [order[i], order[k]] = [order[k], order[i]];
  }
  return order;
}

export function getPhraseForDate(date: Date): NotificationPhrase {
  const list = NOTIFICATION_PHRASES;
  const n = list.length;
  const dayIndex = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  const cycle = Math.floor(dayIndex / n);
  const order = shuffledOrder(n, cycle);
  // Evitar que la última frase de una vuelta coincida con la primera de la siguiente
  if (n > 1) {
    const prev = shuffledOrder(n, cycle - 1);
    if (order[0] === prev[n - 1]) [order[0], order[1]] = [order[1], order[0]];
  }
  return list[order[dayIndex % n]];
}

class NotificationService {
  // Solo true dentro del APK (en la web/PWA se usan las notificaciones del navegador)
  private isCapacitorAvailable(): boolean {
    try {
      return Capacitor.isNativePlatform();
    } catch {
      return false;
    }
  }

  // Request notification permissions (native or web)
  async requestPermission(): Promise<boolean> {
    try {
      if (this.isCapacitorAvailable()) {
        const status = await LocalNotifications.requestPermissions();
        return status.display === 'granted';
      }

      if ('Notification' in window) {
        const permission = await Notification.requestPermission();
        return permission === 'granted';
      }

      return false;
    } catch (e) {
      console.warn('Error requesting notification permission:', e);
      return false;
    }
  }

  // Check current permission state
  async checkPermission(): Promise<'granted' | 'denied' | 'prompt'> {
    try {
      if (this.isCapacitorAvailable()) {
        const status = await LocalNotifications.checkPermissions();
        if (status.display === 'granted') return 'granted';
        if (status.display === 'denied') return 'denied';
        return 'prompt';
      }

      if ('Notification' in window) {
        if (Notification.permission === 'granted') return 'granted';
        if (Notification.permission === 'denied') return 'denied';
        return 'prompt';
      }

      return 'denied';
    } catch {
      return 'denied';
    }
  }

  // Frase al azar (para la notificación de prueba)
  getRandomMessage(): NotificationPhrase {
    return NOTIFICATION_PHRASES[Math.floor(Math.random() * NOTIFICATION_PHRASES.length)];
  }

  // Send an instant test notification
  async sendTestNotification(): Promise<{ success: boolean; message: string }> {
    const msg = this.getRandomMessage();

    sound.playVictory();

    // 1. Try Native Capacitor Local Notifications
    if (this.isCapacitorAvailable()) {
      try {
        const perm = await this.requestPermission();
        if (!perm) {
          return { success: false, message: 'Permiso denegado en tu dispositivo Android.' };
        }

        await LocalNotifications.schedule({
          notifications: [
            {
              id: Date.now() % 100000,
              title: msg.title,
              body: msg.body,
              schedule: { at: new Date(Date.now() + 1000), allowWhileIdle: true }, // 1 second in future
            },
          ],
        });

        return { success: true, message: '¡Notificación enviada al móvil con éxito!' };
      } catch (e: any) {
        console.warn('Capacitor local notification failed, falling back to Web:', e);
      }
    }

    // 2. Web Notification API fallback
    if ('Notification' in window) {
      try {
        let perm = Notification.permission;
        if (perm !== 'granted') {
          perm = await Notification.requestPermission();
        }

        if (perm === 'granted') {
          new Notification(msg.title, {
            body: msg.body,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
          });
          return { success: true, message: '¡Notificación enviada con éxito en tu pantalla!' };
        } else {
          return { success: false, message: 'Los permisos de notificación están desactivados en tu navegador.' };
        }
      } catch (err: any) {
        return { success: false, message: 'Error mostrando notificación web: ' + (err?.message || '') };
      }
    }

    return {
      success: true,
      message: `${msg.title}: ${msg.body}`,
    };
  }

  // Schedule daily notification
  async scheduleDailyReminder(): Promise<void> {
    const settings = storage.getSettings();
    if (!settings.notificationsEnabled) {
      await this.cancelDailyReminders();
      return;
    }

    if (!this.isCapacitorAvailable()) {
      return;
    }

    try {
      const perm = await this.requestPermission();
      if (!perm) return;

      // Quitamos los recordatorios programados antes (no el aviso de descanso)
      await this.cancelDailyReminders();

      const [hoursStr, minsStr] = (settings.notificationTime || '19:00').split(':');
      const h = parseInt(hoursStr, 10);
      const m = parseInt(minsStr, 10);
      const targetHour = Number.isNaN(h) ? 19 : h; // ojo: las 00:xx también son válidas
      const targetMin = Number.isNaN(m) ? 0 : m;

      // Si hoy ya has entrenado, hoy no te molesta: empieza mañana
      const now = new Date();
      const startOffset = storage.hasTrainedToday() ? 1 : 0;
      const routines = storage.getRoutines();
      const history = storage.getWorkoutHistory();
      const plan = activePlan(routines);
      const today = plan ? todayStatus(routines, history, now) : null;
      // Racha en juego: a partir del jueves sin haber entrenado esta semana
      const monday = startOfWeek(now).getTime();
      const trainedThisWeek = history.some((w) => w.startTime >= monday);
      const streak = getMascot(history).streak;

      const notifications = [];
      for (let d = startOffset; d < DAILY_DAYS_AHEAD + startOffset; d++) {
        const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, targetHour, targetMin, 0, 0);
        if (at.getTime() <= now.getTime()) continue;
        const phrase = getPhraseForDate(at);
        let title = phrase.title;
        let body = phrase.body;

        // Con "Tu semana": solo los días que toca entrenar, diciendo qué toca
        if (plan) {
          let routineTitle: string | null = null;
          let shifted = false;
          if (d === 0) {
            if (!today || today.kind !== 'train') continue;
            routineTitle = today.routine.title;
            shifted = today.shifted;
          } else {
            const r = routineForDate(routines, at);
            if (!r) continue;
            routineTitle = r.title;
          }
          title = shifted ? `💪 Te quedó pendiente ${routineTitle}` : `💪 Hoy toca ${routineTitle}`;
        }

        // La mancuerna se preocupa (solo esta semana, si aún no has entrenado)
        const sameWeek = at.getTime() < monday + 7 * 86400000;
        if (sameWeek && !trainedThisWeek && streak > 0 && weekdayIndex(at) >= 3) {
          const mp = MASCOT_PHRASES[(weekdayIndex(at) - 3) % MASCOT_PHRASES.length];
          if (!plan) title = mp.title;
          body = mp.body.replace('{weeks}', String(streak));
          if (plan) body = `${mp.title.replace(/^\S+\s/, '')}. ${body}`;
        }

        notifications.push({
          id: DAILY_REMINDER_ID + d,
          title,
          body,
          schedule: { at, allowWhileIdle: true },
        });
      }

      if (notifications.length > 0) {
        await LocalNotifications.schedule({ notifications });
      }
    } catch (e) {
      console.warn('Could not schedule local notification', e);
    }
  }

  private async cancelDailyReminders(): Promise<void> {
    if (!this.isCapacitorAvailable()) return;
    try {
      const ids = Array.from({ length: DAILY_DAYS_AHEAD + 2 }, (_, i) => ({ id: DAILY_REMINDER_ID + i }));
      await LocalNotifications.cancel({ notifications: ids });
    } catch {
      /* ignorar */
    }
  }

  // Aviso de fin de descanso (para cuando tienes el móvil bloqueado o estás en otra app)
  async scheduleRestEnd(endsAt: number): Promise<void> {
    if (!this.isCapacitorAvailable()) return;
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') return;
      await LocalNotifications.cancel({ notifications: [{ id: REST_END_ID }] }).catch(() => {});
      if (endsAt <= Date.now() + 1000) return;
      await LocalNotifications.schedule({
        notifications: [
          {
            id: REST_END_ID,
            title: '⏱️ ¡Descanso terminado!',
            body: 'A por la siguiente serie 💪',
            schedule: { at: new Date(endsAt), allowWhileIdle: true },
          },
        ],
      });
    } catch (e) {
      console.warn('No se pudo programar el aviso de descanso', e);
    }
  }

  async cancelRestEnd(): Promise<void> {
    if (!this.isCapacitorAvailable()) return;
    try {
      await LocalNotifications.cancel({ notifications: [{ id: REST_END_ID }] });
    } catch {
      /* ignorar */
    }
  }

  // Cancel all scheduled notifications
  async cancelAll(): Promise<void> {
    if (this.isCapacitorAvailable()) {
      try {
        const pending = await LocalNotifications.getPending();
        if (pending.notifications.length > 0) {
          await LocalNotifications.cancel(pending);
        }
      } catch (e) {
        console.warn('Error cancelling notifications:', e);
      }
    }
  }
}

export const notificationService = new NotificationService();
