import { periodKey, previousPeriod, trainedDaysIn, WrappedPeriod } from './wrapped';
import { CompletedWorkout, RoutineTemplate } from '../types/gym';
import { supabase } from './supabaseClient';
import { storage } from './storage';
import { contentKey, mergeBackups } from './cloudSync';
import { computeExerciseRanks, ExerciseRank, overallRank, OverallRank } from './exerciseRanks';
import { calculateUserXP, LIFT_BENCHMARKS } from './ranks';
import { startOfWeek, weeklyStreak } from './stats';
import { competitionService } from './competitionService';

// ---------- Tipos que devuelve el servidor ----------

export interface PublicSummary {
  v?: number;
  level?: number;
  levelTitle?: string;
  overall?: OverallRank | null;
  workouts?: number;
  weekWorkouts?: number;
  weekStart?: number;
  streakWeeks?: number;
  totalVolume?: number;
  lastWorkoutAt?: number;
  /** Días entrenados este mes y el anterior (para el puesto en el resumen del mes) */
  monthKey?: string;
  monthDays?: number;
  prevMonthKey?: string;
  prevMonthDays?: number;
  /** Los 5 básicos: id de ejercicio → rango */
  base?: Record<string, Pick<ExerciseRank, 'score' | 'tier' | 'multiplier' | 'e1rm'>>;
}

export interface PublicUser {
  id: string;
  username: string;
  display_name: string;
  avatar: string;
  /** Foto (data URL pequeña) o null = se muestran las iniciales */
  photo?: string | null;
  last_seen: string;
  summary: PublicSummary;
  stats_updated_at: string | null;
  last_workout_at?: string | null;
}

export interface Me extends PublicUser {
  backup_updated_at: string | null;
  backup_bytes: number | null;
}

export interface WorkoutSummary {
  workout_id: string;
  ended_at: string;
  title: string;
  duration_min: number;
  volume_kg: number;
  sets: number;
  prs: { name: string; value: string }[];
  exercises: { name: string; sets: number; best: string }[];
  user?: PublicUser;
  reactions?: Record<string, number>;
  my_reactions?: string[];
  comments?: WorkoutComment[];
}

export interface WorkoutComment {
  id: string;
  body: string;
  created_at: string;
  user: Pick<PublicUser, 'id' | 'display_name' | 'avatar' | 'photo' | 'username'>;
}

export type WorkoutSocial = Pick<WorkoutSummary, 'reactions' | 'my_reactions' | 'comments'>;

export interface InboxItem {
  kind: 'reaction' | 'comment';
  emoji?: string;
  body?: string;
  at: string;
  workout_id: string;
  title?: string | null;
  user: Pick<PublicUser, 'id' | 'display_name' | 'avatar' | 'photo' | 'username'>;
}

/** Rutina tal como la ven tus amigos */
export interface SharedRoutine {
  id: string;
  title: string;
  description?: string;
  color?: string;
  exercises: RoutineTemplate['exercises'];
}

/** Reacciones: se guardan como emoji en el servidor, en la app se dibujan con iconos propios */
export const REACTIONS = ['🔥', '💪', '🏆'] as const;

export interface DuelInvite {
  id: string;
  room_code: string;
  created_at: string;
  from: PublicUser;
}

export interface FriendsOverview {
  me: Me;
  friends: PublicUser[];
  incoming: PublicUser[];
  outgoing: PublicUser[];
  invites: DuelInvite[];
}

export interface FriendProfile extends PublicUser {
  records: ExerciseRank[];
  workouts: WorkoutSummary[];
  routines?: SharedRoutine[];
}

// ---------- Sesión ----------

const ACCOUNT_KEY = 'irontrack_account';
const SYNCED_KEY = 'irontrack_synced_workouts';
const BACKUP_META_KEY = 'irontrack_backup_meta';
const SETTINGS_KEY = 'irontrack_cloud_settings';
const TIMEOUT_MS = 12000;

interface StoredAccount {
  token: string;
  user: Me;
}

const ERRORS: Record<string, string> = {
  USERNAME_INVALID: 'El usuario debe tener de 3 a 20 caracteres: letras, números, punto o guion bajo.',
  USERNAME_TAKEN: 'Ese nombre de usuario ya existe. Prueba con otro.',
  PASSWORD_SHORT: 'La contraseña debe tener al menos 6 caracteres.',
  LOGIN_FAILED: 'Usuario o contraseña incorrectos.',
  LOCKED: 'Demasiados intentos fallidos. Espera 15 minutos y vuelve a probar.',
  TOO_MANY_SIGNUPS: 'Se han creado muchas cuentas en poco tiempo. Prueba dentro de un rato.',
  SESSION_INVALID: 'Tu sesión ha caducado. Vuelve a entrar.',
  USER_NOT_FOUND: 'No existe ningún usuario con ese nombre.',
  SELF: 'Ese eres tú 😅',
  NOT_FRIENDS: 'Solo puedes ver a tus amigos.',
  NOT_ALLOWED: 'No puedes hacer eso.',
  EMPTY: 'Escribe algo primero.',
  TOO_MANY_REQUESTS: 'Has enviado demasiadas solicitudes. Espera un poco.',
  BACKUP_TOO_BIG: 'La copia es demasiado grande para subirla.',
  BAD_PHOTO: 'Esa foto no se puede usar. Prueba con otra.',
};

export class FriendsError extends Error {}

type Listener = (me: Me | null) => void;
const listeners = new Set<Listener>();

/** Tu usuario guardado en este móvil (sin pedir nada al servidor) */
export function readMe() {
  return readAccount()?.user || null;
}

function readAccount(): StoredAccount | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY);
    return raw ? (JSON.parse(raw) as StoredAccount) : null;
  } catch {
    return null;
  }
}

function writeAccount(acc: StoredAccount | null) {
  try {
    if (acc) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(acc));
    else localStorage.removeItem(ACCOUNT_KEY);
  } catch {
    /* sin almacenamiento */
  }
  listeners.forEach((l) => l(acc?.user ?? null));
}

function withTimeout<T>(p: PromiseLike<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(
      () => reject(new FriendsError('El servidor no responde. Revisa tu conexión a internet.')),
      TIMEOUT_MS
    );
    Promise.resolve(p).then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  let res: { data: unknown; error: { message?: string } | null };
  try {
    res = (await withTimeout(supabase.rpc(fn, args))) as typeof res;
  } catch (e) {
    if (e instanceof FriendsError) throw e;
    throw new FriendsError('No hay conexión con el servidor. Revisa tu internet.');
  }
  if (res.error) {
    const code = Object.keys(ERRORS).find((k) => res.error?.message?.includes(k));
    if (code === 'SESSION_INVALID') writeAccount(null);
    throw new FriendsError(code ? ERRORS[code] : 'Algo ha fallado en el servidor. Inténtalo de nuevo.');
  }
  return res.data as T;
}

function token(): string {
  const acc = readAccount();
  if (!acc) throw new FriendsError(ERRORS.SESSION_INVALID);
  return acc.token;
}

function onLoggedIn(acc: StoredAccount) {
  writeAccount(acc);
  // El duelo usa el mismo nombre y avatar que la cuenta
  competitionService.setUserName(acc.user.display_name);
  competitionService.setUserAvatar(acc.user.avatar);
  // Lo que ya está en este móvil se sube como "nuevo" para los amigos (solo los últimos)
  localStorage.removeItem(SYNCED_KEY);
}

// ---------- Datos públicos que ven los amigos ----------

export function buildPublicStats(history = storage.getWorkoutHistory()) {
  const profile = storage.getUserProfile();
  const ranks = computeExerciseRanks(history, storage.getExercises(), profile);
  const xp = calculateUserXP(history, storage.getPersonalRecords());
  const weekStart = startOfWeek(Date.now());
  const base: PublicSummary['base'] = {};
  LIFT_BENCHMARKS.forEach((b) => {
    const r = ranks.find((x) => x.id === b.defaultExerciseId);
    if (r) base[b.defaultExerciseId] = { score: r.score, tier: r.tier, multiplier: r.multiplier, e1rm: r.e1rm };
  });
  const summary: PublicSummary = {
    v: 1,
    level: xp.level,
    levelTitle: xp.levelTitle,
    overall: overallRank(ranks),
    workouts: history.length,
    weekWorkouts: history.filter((w) => (w.endTime || w.startTime) >= weekStart).length,
    weekStart,
    streakWeeks: weeklyStreak(history),
    totalVolume: Math.round(history.reduce((s, w) => s + (w.totalVolumeKg || 0), 0)),
    lastWorkoutAt: history.reduce((m, w) => Math.max(m, w.endTime || w.startTime), 0) || undefined,
    ...(() => {
      const now = new Date();
      const cur: WrappedPeriod = { kind: 'month', year: now.getFullYear(), month: now.getMonth() };
      const prev = previousPeriod(cur);
      return { monthKey: periodKey(cur), monthDays: trainedDaysIn(history, cur), prevMonthKey: periodKey(prev), prevMonthDays: trainedDaysIn(history, prev) };
    })(),
    base,
  };
  // Rutinas que tus amigos pueden ver y copiar (sin pesos: cada uno pone los suyos)
  const routines: SharedRoutine[] = storage
    .getRoutines()
    .slice(0, 30)
    .map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description?.slice(0, 200),
      color: r.color,
      exercises: r.exercises.slice(0, 25).map((e) => ({
        exerciseId: e.exerciseId,
        targetSets: e.targetSets,
        defaultReps: e.defaultReps,
        restSeconds: e.restSeconds,
        notes: e.notes,
        repsMin: e.repsMin,
        repsMax: e.repsMax,
        supersetId: e.supersetId,
      })),
    }));
  return { summary, records: ranks, routines };
}

function fmtSet(weight: number, reps: number) {
  return weight > 0 ? `${String(weight).replace('.', ',')} kg × ${reps}` : `${reps} reps`;
}

export function summarizeWorkout(w: CompletedWorkout) {
  const exercises = (w.exercises || [])
    .map((e) => {
      const sets = (e.sets || []).filter((s) => s.completed && s.type !== 'calentamiento' && s.reps > 0);
      if (sets.length === 0) return null;
      const best = sets.reduce((b, s) => (s.weight * (1 + s.reps / 30) > b.weight * (1 + b.reps / 30) ? s : b));
      return { name: e.exercise?.name || 'Ejercicio', sets: sets.length, best: fmtSet(best.weight, best.reps) };
    })
    .filter(Boolean)
    .slice(0, 20);
  return {
    id: w.id,
    ended_at: w.endTime || w.startTime,
    title: w.title || 'Entreno',
    duration_min: Math.round((w.durationSeconds || 0) / 60),
    volume_kg: Math.round(w.totalVolumeKg || 0),
    sets: w.totalSets || 0,
    prs: (w.personalRecords || []).slice(0, 10).map((p) => ({ name: p.exerciseName, value: p.value })),
    exercises,
  };
}

function readSynced(): Set<string> | null {
  try {
    const raw = localStorage.getItem(SYNCED_KEY);
    return raw ? new Set(JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
}

// ---------- Copia en la nube ----------

export interface CloudSettings {
  autoBackup: boolean;
}

function hashString(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${s.length}:${h >>> 0}`;
}

function exportForBackup(): string {
  // El entreno en curso no va en la copia: es temporal
  return storage.exportAllData();
}

const syncListeners = new Set<() => void>();

// ---------- API ----------

export const friendsApi = {
  getMe(): Me | null {
    return readAccount()?.user ?? null;
  },

  isLoggedIn(): boolean {
    return !!readAccount();
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  async register(username: string, displayName: string, password: string, avatar: string): Promise<Me> {
    const res = await rpc<{ token: string; user: Me }>('acc_register', {
      p_username: username,
      p_display_name: displayName,
      p_password: password,
      p_avatar: avatar,
    });
    onLoggedIn(res);
    return res.user;
  },

  async login(username: string, password: string): Promise<Me> {
    const res = await rpc<{ token?: string; user?: Me; error?: string }>('acc_login', {
      p_username: username,
      p_password: password,
    });
    if (!res?.token || !res.user) throw new FriendsError(ERRORS[res?.error || 'LOGIN_FAILED'] || ERRORS.LOGIN_FAILED);
    onLoggedIn({ token: res.token, user: res.user });
    return res.user;
  },

  async logout(): Promise<void> {
    const acc = readAccount();
    writeAccount(null);
    localStorage.removeItem(SYNCED_KEY);
    localStorage.removeItem(BACKUP_META_KEY);
    if (acc) {
      try {
        await rpc('acc_logout', { p_token: acc.token });
      } catch {
        /* da igual: la sesión ya no está en el móvil */
      }
    }
  },

  async refreshMe(): Promise<Me | null> {
    const acc = readAccount();
    if (!acc) return null;
    const user = await rpc<Me>('acc_me', { p_token: acc.token });
    writeAccount({ ...acc, user });
    return user;
  },

  async updateProfile(displayName: string, avatar: string): Promise<Me> {
    const acc = readAccount();
    const user = await rpc<Me>('acc_update', { p_token: token(), p_display_name: displayName, p_avatar: avatar });
    if (acc) writeAccount({ ...acc, user });
    competitionService.setUserName(user.display_name);
    competitionService.setUserAvatar(user.avatar);
    return user;
  },

  /** Foto de perfil (data URL ya reducida) o '' para volver a las iniciales */
  async setPhoto(photo: string): Promise<Me> {
    const acc = readAccount();
    const user = await rpc<Me>('acc_set_photo', { p_token: token(), p_photo: photo });
    if (acc) writeAccount({ ...acc, user });
    return user;
  },

  async changePassword(oldPass: string, newPass: string): Promise<void> {
    await rpc('acc_change_password', { p_token: token(), p_old: oldPass, p_new: newPass });
  },

  // Amigos
  overview(): Promise<FriendsOverview> {
    return rpc<FriendsOverview>('friends_overview', { p_token: token() }).then((o) => {
      const acc = readAccount();
      if (acc && o?.me) writeAccount({ ...acc, user: o.me });
      return o;
    });
  },
  request(username: string): Promise<'sent' | 'accepted' | 'already' | 'pending'> {
    return rpc('friends_request', { p_token: token(), p_username: username.replace(/^@/, '') });
  },
  respond(otherId: string, accept: boolean): Promise<void> {
    return rpc('friends_respond', { p_token: token(), p_other: otherId, p_accept: accept });
  },
  remove(otherId: string): Promise<void> {
    return rpc('friends_remove', { p_token: token(), p_other: otherId });
  },
  profile(otherId: string): Promise<FriendProfile> {
    return rpc('friend_profile', { p_token: token(), p_other: otherId });
  },
  feed(limit = 30): Promise<WorkoutSummary[]> {
    return rpc('friends_feed', { p_token: token(), p_limit: limit });
  },
  react(ownerId: string, workoutId: string, emoji: string): Promise<WorkoutSocial> {
    return rpc('react_toggle', { p_token: token(), p_owner: ownerId, p_workout_id: workoutId, p_emoji: emoji });
  },
  comment(ownerId: string, workoutId: string, body: string): Promise<WorkoutSocial> {
    return rpc('comment_add', { p_token: token(), p_owner: ownerId, p_workout_id: workoutId, p_body: body });
  },
  hideComment(commentId: string): Promise<WorkoutSocial> {
    return rpc('comment_hide', { p_token: token(), p_comment: commentId });
  },
  inbox(): Promise<InboxItem[]> {
    return rpc('social_inbox', { p_token: token() });
  },
  hideWorkout(workoutId: string): Promise<void> {
    return rpc('hide_workout', { p_token: token(), p_workout_id: workoutId });
  },

  // Retos
  async challenge(otherId: string): Promise<string> {
    const code = await competitionService.createRoom('tonnage');
    await rpc('duel_invite', { p_token: token(), p_other: otherId, p_room_code: code });
    return code;
  },
  async acceptInvite(invite: DuelInvite): Promise<boolean> {
    await rpc('duel_invite_respond', { p_token: token(), p_invite: invite.id, p_accept: true });
    const me = readAccount()?.user;
    return competitionService.joinRoom(invite.room_code, me?.display_name, me?.avatar);
  },
  declineInvite(invite: DuelInvite): Promise<void> {
    return rpc('duel_invite_respond', { p_token: token(), p_invite: invite.id, p_accept: false });
  },

  // Sincronización: estadísticas públicas + resúmenes de entrenos nuevos
  async syncStats(): Promise<void> {
    if (!readAccount()) return;
    const history = storage.getWorkoutHistory();
    const { summary, records, routines } = buildPublicStats(history);
    const synced = readSynced();
    const sorted = [...history].sort((a, b) => (b.endTime || b.startTime) - (a.endTime || a.startTime));
    // Primera vez: solo los últimos 10 para no llenar la actividad de golpe
    const pending = (synced ? sorted.filter((w) => !synced.has(w.id)) : sorted.slice(0, 10)).slice(0, 60);
    await rpc('sync_stats', {
      p_token: token(),
      p_stats: { summary, records, routines },
      p_summaries: pending.map(summarizeWorkout),
    });
    try {
      localStorage.setItem(SYNCED_KEY, JSON.stringify(history.map((w) => w.id)));
    } catch {
      /* nada */
    }
  },

  // Copia en la nube
  getCloudSettings(): CloudSettings {
    try {
      return { autoBackup: true, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') as Partial<CloudSettings>) };
    } catch {
      return { autoBackup: true };
    }
  },
  saveCloudSettings(s: CloudSettings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  },

  /**
   * Sincroniza con la nube: une lo de este móvil con lo que haya en la copia
   * (de otro móvil con la misma cuenta) y sube el resultado.
   * Devuelve changedLocal = true si han llegado datos nuevos a este móvil.
   */
  async syncNow(): Promise<{ changedLocal: boolean; updated_at?: string; bytes?: number }> {
    const cloud = await this.getBackup().catch((e) => {
      throw e;
    });
    const localData = exportForBackup();
    let finalData = localData;
    let changedLocal = false;
    if (cloud?.data) {
      const merged = mergeBackups(localData, cloud.data);
      if (contentKey(merged) !== contentKey(localData)) {
        if (!storage.importAllData(merged)) throw new FriendsError('No se ha podido unir la copia de la nube.');
        storage.rebuildPersonalRecords();
        changedLocal = true;
      }
      finalData = exportForBackup();
      if (contentKey(finalData) === contentKey(cloud.data)) {
        localStorage.setItem(BACKUP_META_KEY, JSON.stringify({ hash: hashString(finalData), at: Date.now() }));
        return { changedLocal, updated_at: cloud.updated_at, bytes: cloud.bytes };
      }
    }
    const res = await rpc<{ updated_at: string; bytes: number }>('backup_put', { p_token: token(), p_data: finalData });
    localStorage.setItem(BACKUP_META_KEY, JSON.stringify({ hash: hashString(finalData), at: Date.now() }));
    const acc = readAccount();
    if (acc) writeAccount({ ...acc, user: { ...acc.user, backup_updated_at: res.updated_at, backup_bytes: res.bytes } });
    return { changedLocal, ...res };
  },

  /** "Guardar ahora": también une con la nube, para no pisar lo de otro móvil */
  async backupNow(): Promise<{ updated_at: string; bytes: number; changedLocal: boolean }> {
    const r = await this.syncNow();
    return { updated_at: r.updated_at || new Date().toISOString(), bytes: r.bytes || 0, changedLocal: r.changedLocal };
  },

  /** Sincronización automática (si está activada en Cuenta) */
  async autoBackupIfNeeded(): Promise<boolean> {
    if (!readAccount() || !this.getCloudSettings().autoBackup) return false;
    if (storage.getWorkoutHistory().length === 0 && storage.getRoutines().length === 0) return false;
    const r = await this.syncNow();
    return r.changedLocal;
  },

  async getBackup(): Promise<{ data: string; updated_at: string; bytes: number } | null> {
    return rpc('backup_get', { p_token: token() });
  },

  async restoreBackup(): Promise<boolean> {
    const b = await this.getBackup();
    if (!b?.data) throw new FriendsError('No tienes ninguna copia en la nube todavía.');
    const ok = storage.importAllData(b.data);
    if (!ok) throw new FriendsError('La copia está dañada y no se ha podido cargar.');
    localStorage.setItem(BACKUP_META_KEY, JSON.stringify({ hash: hashString(exportForBackup()), at: Date.now() }));
    return true;
  },

  /**
   * Lo que se hace al abrir la app, al volver a ella y al terminar un entreno. Nunca lanza errores.
   * Devuelve true si han llegado datos de otro móvil (hay que refrescar las pantallas).
   */
  async backgroundSync(): Promise<boolean> {
    if (!readAccount()) return false;
    let changed = false;
    try {
      changed = await this.autoBackupIfNeeded();
    } catch (e) {
      console.warn('Sincronización:', e);
    }
    try {
      await this.syncStats();
    } catch (e) {
      console.warn('Sync amigos:', e);
    }
    if (changed) syncListeners.forEach((fn) => fn());
    return changed;
  },

  /** Avisa cuando llegan datos nuevos de otro móvil */
  onRemoteChange(fn: () => void): () => void {
    syncListeners.add(fn);
    return () => syncListeners.delete(fn);
  },
};

// ---------- Utilidades de texto ----------

export function timeAgo(iso: string | number | null | undefined): string {
  if (!iso) return '';
  const t = typeof iso === 'number' ? iso : new Date(iso).getTime();
  const diff = Math.max(0, Date.now() - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'ayer';
  if (d < 7) return `hace ${d} días`;
  return new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

/** Entrenos de esta semana, contando solo si el dato es de esta semana */
export function weekWorkoutsOf(s: PublicSummary | undefined): number {
  if (!s?.weekStart || s.weekStart !== startOfWeek(Date.now())) return 0;
  return s.weekWorkouts || 0;
}
