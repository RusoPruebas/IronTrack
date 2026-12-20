import { Exercise, RoutineTemplate, CompletedWorkout, ActiveWorkout, PersonalRecord, UserProfile, CableMachine, WorkoutExercise, Gym, BodyEntry, EquipmentType } from '../types/gym';
import { DEFAULT_EXERCISES } from '../data/defaultExercises';
import { DEFAULT_TEMPLATES } from '../data/defaultTemplates';

import { exerciseVideos } from './exerciseVideos';

const DEFAULT_IDS = new Set(DEFAULT_EXERCISES.map((e) => e.id));

const KEYS = {
  CUSTOM_EXERCISES: 'irontrack_custom_exercises',
  ROUTINES: 'irontrack_routines',
  WORKOUT_HISTORY: 'irontrack_workout_history',
  ACTIVE_WORKOUT: 'irontrack_active_workout',
  PERSONAL_RECORDS: 'irontrack_personal_records',
  SETTINGS: 'irontrack_settings',
  USER_PROFILE: 'irontrack_user_profile',
  CABLES: 'irontrack_cables',
  CABLE_PRS: 'irontrack_cable_prs',
  DELETED: 'irontrack_deleted',
  ROUTINES_ORDER_AT: 'irontrack_routines_order_at',
  WEEK_PLAN: 'irontrack_week_plan',
  GYMS: 'irontrack_gyms',
  CURRENT_GYM: 'irontrack_current_gym',
  BODY_LOG: 'irontrack_body_log',
};

/** Lo borrado se recuerda (id → cuándo) para que otro móvil no lo vuelva a traer al sincronizar */
export interface Tombstones {
  routines: Record<string, number>;
  workouts: Record<string, number>;
  exercises: Record<string, number>;
  body?: Record<string, number>;
  gyms?: Record<string, number>;
}

/** Material cuyo peso cambia de un gimnasio a otro (máquinas y poleas) */
export const gymDependent = (eq?: EquipmentType | string) => eq === 'maquina' || eq === 'polea' || eq === 'smith';

// Clave de récord: por ejercicio, y además por polea si se ha elegido una
export const prKeyFor = (exerciseId: string, cableId?: string) =>
  cableId ? `${exerciseId}@${cableId}` : exerciseId;

/**
 * ¿Este ejercicio del historial cuenta como "el mismo"?
 * cableId === undefined → no se filtra por polea (comportamiento antiguo)
 * cableId === null      → solo los que no tienen polea elegida
 * cableId === 'xxx'     → solo los hechos en esa polea
 */
const sameExercise = (e: WorkoutExercise, exerciseId: string, cableId?: string | null) => {
  if (e.exerciseId !== exerciseId) return false;
  if (cableId === undefined) return true;
  if (cableId === null) return !e.cableId;
  return e.cableId === cableId;
};

/**
 * Para máquinas y poleas, solo cuentan los entrenos del gimnasio actual
 * (si tienes gimnasios creados). Barra, mancuernas y peso corporal valen en todos.
 */
const inCurrentGym = (w: { gymId?: string }, e: WorkoutExercise, gym: string | null, defaultGym: string | null) =>
  !gym || !gymDependent(e.exercise?.equipment) || (w.gymId || defaultGym) === gym;


export interface AppSettings {
  soundEnabled: boolean;
  vibrateEnabled: boolean;
  defaultRestSeconds: number;
  weightUnit: 'kg' | 'lbs';
  barWeight: number;
  notificationsEnabled: boolean;
  notificationTime: string; // e.g. "19:00"
  notificationTone: 'savage' | 'friendly' | 'streak';
  /** Saltos de peso de tu gimnasio (kg). Si falta uno se usa lo típico. */
  increments?: Partial<Record<'barra' | 'mancuernas' | 'maquina' | 'polea' | 'kettlebell', number>>;
  /** Saltos de peso de cada gimnasio (si tienes varios) */
  gymIncrements?: Record<string, Partial<Record<'barra' | 'mancuernas' | 'maquina' | 'polea' | 'kettlebell', number>>>;
}

const DEFAULT_SETTINGS: AppSettings = {
  soundEnabled: true,
  vibrateEnabled: true,
  defaultRestSeconds: 90,
  weightUnit: 'kg',
  barWeight: 20,
  notificationsEnabled: true,
  notificationTime: '19:00',
  notificationTone: 'savage',
};

const DEFAULT_PROFILE: UserProfile = {
  bodyWeight: 70,
  gender: 'male',
  heightCm: 175,
  experienceMonths: 0,
  name: 'Atleta',
};

export class StorageService {
  // Exercises
  getExercises(): Exercise[] {
    try {
      const customStr = localStorage.getItem(KEYS.CUSTOM_EXERCISES);
      let custom: Exercise[] = customStr ? JSON.parse(customStr) : [];
      // Versiones antiguas copiaban un ejercicio de la lista al cambiarle el vídeo y salía repetido:
      // el vídeo se pasa a su sitio y se quita la copia
      const dupes = custom.filter((c) => DEFAULT_IDS.has(c.id));
      if (dupes.length > 0) {
        exerciseVideos.migrateFromCustomExercises(dupes);
        custom = custom.filter((c) => !DEFAULT_IDS.has(c.id));
        localStorage.setItem(KEYS.CUSTOM_EXERCISES, JSON.stringify(custom));
      }
      return [...DEFAULT_EXERCISES, ...custom];
    } catch {
      return DEFAULT_EXERCISES;
    }
  }

  saveCustomExercise(exercise: Exercise): void {
    try {
      const customStr = localStorage.getItem(KEYS.CUSTOM_EXERCISES);
      const custom: Exercise[] = customStr ? JSON.parse(customStr) : [];
      const updated = [...custom.filter(e => e.id !== exercise.id), { ...exercise, isCustom: true }];
      localStorage.setItem(KEYS.CUSTOM_EXERCISES, JSON.stringify(updated));
    } catch (e) {
      console.error('Error saving custom exercise', e);
    }
  }

  deleteCustomExercise(id: string): void {
    try {
      const customStr = localStorage.getItem(KEYS.CUSTOM_EXERCISES);
      if (!customStr) return;
      const custom: Exercise[] = JSON.parse(customStr);
      const updated = custom.filter(e => e.id !== id);
      localStorage.setItem(KEYS.CUSTOM_EXERCISES, JSON.stringify(updated));
      this.markDeleted('exercises', id);
    } catch (e) {
      console.error('Error deleting custom exercise', e);
    }
  }

  // Routines (Unlimited!)
  getRoutines(): RoutineTemplate[] {
    try {
      const stored = localStorage.getItem(KEYS.ROUTINES);
      if (!stored) {
        // Initialize with default templates
        localStorage.setItem(KEYS.ROUTINES, JSON.stringify(DEFAULT_TEMPLATES));
        return DEFAULT_TEMPLATES;
      }
      return JSON.parse(stored);
    } catch {
      return DEFAULT_TEMPLATES;
    }
  }

  saveRoutine(routine: RoutineTemplate): void {
    try {
      routine = { ...routine, updatedAt: Date.now() };
      const routines = this.getRoutines();
      const existingIdx = routines.findIndex(r => r.id === routine.id);
      let updated: RoutineTemplate[];
      if (existingIdx >= 0) {
        updated = [...routines];
        updated[existingIdx] = routine;
      } else {
        updated = [routine, ...routines];
      }
      localStorage.setItem(KEYS.ROUTINES, JSON.stringify(updated));
    } catch (e) {
      console.error('Error saving routine', e);
    }
  }

  saveRoutines(routines: RoutineTemplate[]): void {
    try {
      // Marca como editadas las que cambian y apunta si cambia el orden
      const prev = this.getRoutines();
      const prevById = new Map(prev.map((r) => [r.id, JSON.stringify({ ...r, updatedAt: 0 })]));
      const now = Date.now();
      routines = routines.map((r) =>
        prevById.get(r.id) === JSON.stringify({ ...r, updatedAt: 0 }) ? r : { ...r, updatedAt: now }
      );
      if (prev.map((r) => r.id).join('|') !== routines.map((r) => r.id).join('|')) {
        localStorage.setItem(KEYS.ROUTINES_ORDER_AT, String(now));
      }
      localStorage.setItem(KEYS.ROUTINES, JSON.stringify(routines));
    } catch (e) {
      console.error('Error saving routines', e);
    }
  }

  deleteRoutine(id: string): void {
    try {
      const routines = this.getRoutines();
      const updated = routines.filter(r => r.id !== id);
      localStorage.setItem(KEYS.ROUTINES, JSON.stringify(updated));
      this.markDeleted('routines', id);
    } catch (e) {
      console.error('Error deleting routine', e);
    }
  }

  /** Saltos de peso del gimnasio actual */
  getIncrements(): AppSettings['increments'] {
    const st = this.getSettings();
    const gym = this.getCurrentGymId();
    return (gym && st.gymIncrements?.[gym]) || st.increments || {};
  }

  saveIncrements(inc: AppSettings['increments']): void {
    const st = this.getSettings();
    const gym = this.getCurrentGymId();
    if (gym) this.saveSettings({ ...st, gymIncrements: { ...(st.gymIncrements || {}), [gym]: inc || {} } });
    else this.saveSettings({ ...st, increments: inc });
  }

  // ---------- Gimnasios ----------
  getGyms(): Gym[] {
    try {
      const data = localStorage.getItem(KEYS.GYMS);
      const list: Gym[] = data ? JSON.parse(data) : [];
      return list.sort((a, b) => a.createdAt - b.createdAt);
    } catch {
      return [];
    }
  }

  /** El primero que creaste: los entrenos antiguos (sin gimnasio) cuentan como suyos */
  getDefaultGymId(): string | null {
    return this.getGyms()[0]?.id || null;
  }

  /** Gimnasio en el que estás ahora (null si no usas gimnasios) */
  getCurrentGymId(): string | null {
    const gyms = this.getGyms();
    if (gyms.length === 0) return null;
    const cur = localStorage.getItem(KEYS.CURRENT_GYM);
    return cur && gyms.some((g) => g.id === cur) ? cur : gyms[0].id;
  }

  getCurrentGym(): Gym | null {
    const id = this.getCurrentGymId();
    return id ? this.getGyms().find((g) => g.id === id) || null : null;
  }

  setCurrentGym(id: string): void {
    localStorage.setItem(KEYS.CURRENT_GYM, id);
  }

  getGymName(id?: string | null): string | undefined {
    const gid = id || this.getDefaultGymId();
    return gid ? this.getGyms().find((g) => g.id === gid)?.name : undefined;
  }

  addGym(name: string): Gym {
    const gyms = this.getGyms();
    const gym: Gym = { id: `gym_${Date.now().toString(36)}`, name: name.trim().slice(0, 30), createdAt: Date.now() };
    localStorage.setItem(KEYS.GYMS, JSON.stringify([...gyms, gym]));
    if (gyms.length === 0) this.setCurrentGym(gym.id);
    return gym;
  }

  renameGym(id: string, name: string): void {
    const gyms = this.getGyms().map((g) => (g.id === id ? { ...g, name: name.trim().slice(0, 30) } : g));
    localStorage.setItem(KEYS.GYMS, JSON.stringify(gyms));
  }

  /** Borra un gimnasio (no el primero). Sus entrenos se quedan en el historial. */
  deleteGym(id: string): void {
    if (id === this.getDefaultGymId()) return;
    localStorage.setItem(KEYS.GYMS, JSON.stringify(this.getGyms().filter((g) => g.id !== id)));
    this.markDeleted('gyms', id);
    if (localStorage.getItem(KEYS.CURRENT_GYM) === id) localStorage.removeItem(KEYS.CURRENT_GYM);
  }

  /** Gimnasio de un entreno (los antiguos, del primero) */
  gymOfWorkout(w: { gymId?: string }): string | null {
    return w.gymId || this.getDefaultGymId();
  }

  // Poleas: todas las guardadas (de todos los gimnasios)
  getAllCables(): CableMachine[] {
    try {
      const data = localStorage.getItem(KEYS.CABLES);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  // Poleas del gimnasio actual
  getCables(): CableMachine[] {
    const gym = this.getCurrentGymId();
    const def = this.getDefaultGymId();
    const all = this.getAllCables();
    return gym ? all.filter((c) => (c.gymId || def) === gym) : all;
  }

  addCable(name: string): CableMachine {
    const gymId = this.getCurrentGymId() || undefined;
    const cable: CableMachine = { id: `cable_${Date.now().toString(36)}`, name: name.trim().slice(0, 40), ...(gymId ? { gymId } : {}) };
    localStorage.setItem(KEYS.CABLES, JSON.stringify([...this.getAllCables(), cable]));
    return cable;
  }

  renameCable(id: string, name: string): void {
    const cables = this.getAllCables().map((c) => (c.id === id ? { ...c, name: name.trim().slice(0, 40) } : c));
    localStorage.setItem(KEYS.CABLES, JSON.stringify(cables));
  }

  deleteCable(id: string): void {
    localStorage.setItem(KEYS.CABLES, JSON.stringify(this.getAllCables().filter((c) => c.id !== id)));
  }

  getCableName(id?: string): string | undefined {
    if (!id) return undefined;
    return this.getAllCables().find((c) => c.id === id)?.name;
  }

  /** ¿Es una polea del gimnasio actual? */
  isCableHere(id?: string): boolean {
    return !!id && this.getCables().some((c) => c.id === id);
  }

  // ---------- Peso corporal y medidas ----------
  getBodyLog(): BodyEntry[] {
    try {
      const data = localStorage.getItem(KEYS.BODY_LOG);
      const list: BodyEntry[] = data ? JSON.parse(data) : [];
      return list.sort((a, b) => b.date - a.date);
    } catch {
      return [];
    }
  }

  /** Guarda (o cambia) una entrada. Si lleva peso y es la más reciente, actualiza tu peso del perfil. */
  saveBodyEntry(entry: BodyEntry): void {
    const list = this.getBodyLog().filter((e) => e.id !== entry.id);
    list.push(entry);
    localStorage.setItem(KEYS.BODY_LOG, JSON.stringify(list));
    const latest = list.filter((e) => e.weight).sort((a, b) => b.date - a.date)[0];
    if (latest?.weight) {
      const profile = this.getUserProfile();
      if (profile.bodyWeight !== latest.weight) this.saveUserProfile({ ...profile, bodyWeight: latest.weight });
    }
  }

  deleteBodyEntry(id: string): void {
    localStorage.setItem(KEYS.BODY_LOG, JSON.stringify(this.getBodyLog().filter((e) => e.id !== id)));
    this.markDeleted('body', id);
  }

  // Última polea usada en un ejercicio (para dejarla elegida por defecto)
  getLastCableForExercise(exerciseId: string): string | undefined {
    for (const workout of this.getWorkoutHistory()) {
      const ex = workout.exercises.find((e) => e.exerciseId === exerciseId && e.sets?.some((s) => s.completed));
      if (ex && (!ex.cableId || this.isCableHere(ex.cableId))) return ex.cableId && this.isCableHere(ex.cableId) ? ex.cableId : undefined;
    }
    return undefined;
  }

  // Active workout session
  getActiveWorkout(): ActiveWorkout | null {
    try {
      const data = localStorage.getItem(KEYS.ACTIVE_WORKOUT);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }

  saveActiveWorkout(workout: ActiveWorkout | null): void {
    try {
      if (!workout) {
        localStorage.removeItem(KEYS.ACTIVE_WORKOUT);
      } else {
        // El entreno se marca con el gimnasio donde estás al empezarlo
        if (!workout.gymId) {
          const gym = this.getCurrentGymId();
          if (gym) workout = { ...workout, gymId: gym };
        }
        localStorage.setItem(KEYS.ACTIVE_WORKOUT, JSON.stringify(workout));
      }
    } catch (e) {
      console.error('Error saving active workout', e);
    }
  }

  // History & Completed workouts
  getWorkoutHistory(): CompletedWorkout[] {
    try {
      this.ensureDataCleaned();
      const data = localStorage.getItem(KEYS.WORKOUT_HISTORY);
      if (!data) return [];
      return JSON.parse(data);
    } catch {
      return [];
    }
  }

  saveCompletedWorkout(workout: CompletedWorkout): void {
    try {
      const history = this.getWorkoutHistory();
      const updated = [workout, ...history];
      localStorage.setItem(KEYS.WORKOUT_HISTORY, JSON.stringify(updated));

      // Update PRs
      this.updatePersonalRecordsFromWorkout(workout);
    } catch (e) {
      console.error('Error saving completed workout', e);
    }
  }

  deleteWorkoutFromHistory(id: string): void {
    try {
      const history = this.getWorkoutHistory();
      const updated = history.filter(w => w.id !== id);
      localStorage.setItem(KEYS.WORKOUT_HISTORY, JSON.stringify(updated));
      this.markDeleted('workouts', id);
      this.rebuildPersonalRecords();
    } catch (e) {
      console.error('Error deleting workout', e);
    }
  }

  // PRs
  getPersonalRecords(): Record<string, PersonalRecord> {
    try {
      this.ensureDataCleaned();
      const data = localStorage.getItem(KEYS.PERSONAL_RECORDS);
      if (!data) return {};
      return JSON.parse(data);
    } catch {
      return {};
    }
  }

  // Récords por polea (aparte, para no mezclarlos con los récords generales)
  getCablePersonalRecords(): Record<string, PersonalRecord> {
    try {
      const data = localStorage.getItem(KEYS.CABLE_PRS);
      return data ? JSON.parse(data) : {};
    } catch {
      return {};
    }
  }

  // Récord que aplica a un ejercicio: el de esa polea si hay polea elegida, si no el general
  getRecordFor(exerciseId: string, cableId?: string): PersonalRecord | undefined {
    if (cableId) return this.getCablePersonalRecords()[prKeyFor(exerciseId, cableId)];
    return this.getPersonalRecords()[exerciseId];
  }

  private applySetToRecords(
    prs: Record<string, PersonalRecord>,
    key: string,
    exerciseId: string,
    set: { weight: number; reps: number },
    dateStr: string
  ) {
    const currentPr = prs[key];
    const est1rm = Math.round(set.weight * (1 + set.reps / 30));
    const volume = set.weight * set.reps;
    if (!currentPr) {
      prs[key] = {
        exerciseId,
        maxWeight: set.weight,
        maxWeightReps: set.reps,
        maxVolumeSet: volume,
        estimatedOneRepMax: est1rm,
        date: dateStr,
      };
      return;
    }
    let updated = false;
    if (set.weight > currentPr.maxWeight) {
      currentPr.maxWeight = set.weight;
      currentPr.maxWeightReps = set.reps;
      updated = true;
    }
    if (volume > currentPr.maxVolumeSet) {
      currentPr.maxVolumeSet = volume;
      updated = true;
    }
    if (est1rm > currentPr.estimatedOneRepMax) {
      currentPr.estimatedOneRepMax = est1rm;
      updated = true;
    }
    if (updated) currentPr.date = dateStr;
  }

  private updatePersonalRecordsFromWorkout(workout: CompletedWorkout) {
    const prs = this.getPersonalRecords();
    const cablePrs = this.getCablePersonalRecords();
    const dateStr = new Date(workout.endTime).toISOString().split('T')[0];

    workout.exercises.forEach(we => {
      we.sets.forEach(set => {
        if (!set.completed || set.weight <= 0) return;
        this.applySetToRecords(prs, we.exerciseId, we.exerciseId, set, dateStr);
        if (we.cableId) {
          this.applySetToRecords(cablePrs, prKeyFor(we.exerciseId, we.cableId), we.exerciseId, set, dateStr);
        }
      });
    });

    localStorage.setItem(KEYS.PERSONAL_RECORDS, JSON.stringify(prs));
    localStorage.setItem(KEYS.CABLE_PRS, JSON.stringify(cablePrs));
  }

  // Get previous weights & reps for an exercise from recent history (single summary)
  getPreviousPerformance(exerciseId: string): { weight: number; reps: number } | null {
    const history = this.getWorkoutHistory();
    for (const workout of history) {
      const matchedEx = workout.exercises.find(e => e.exerciseId === exerciseId);
      if (matchedEx && matchedEx.sets && matchedEx.sets.length > 0) {
        const completedSets = matchedEx.sets.filter(s => s.completed && s.weight > 0);
        if (completedSets.length > 0) {
          // Return the heaviest or first heavy set
          const heaviest = completedSets.reduce((max, s) => s.weight > max.weight ? s : max, completedSets[0]);
          return { weight: heaviest.weight, reps: heaviest.reps };
        }
      }
    }
    return null;
  }

  // Get full array of previous sets for an exercise from the most recent workout (set by set)
  getPreviousSetsForExercise(exerciseId: string, cableId?: string | null, gymId?: string | null): { weight: number; reps: number; type?: any; rir?: number }[] {
    const history = this.getWorkoutHistory();
    const gym = gymId === undefined ? this.getCurrentGymId() : gymId;
    const def = this.getDefaultGymId();
    for (const workout of history) {
      const matchedEx = workout.exercises.find(e => sameExercise(e, exerciseId, cableId) && inCurrentGym(workout, e, gym, def));
      if (matchedEx && matchedEx.sets && matchedEx.sets.length > 0) {
        const completedSets = matchedEx.sets.filter(s => s.completed && (s.weight > 0 || s.reps > 0));
        if (completedSets.length > 0) {
          return completedSets.map(s => ({
            weight: s.weight,
            reps: s.reps,
            type: s.type,
            rir: s.rir ?? (typeof s.rpe === 'number' ? Math.max(0, Math.round(10 - s.rpe)) : undefined),
          }));
        }
      }
    }
    return [];
  }

  /** Últimas sesiones de un ejercicio (la más reciente primero) con sus series hechas */
  getRecentSessionsForExercise(exerciseId: string, cableId?: string | null, n = 4): { date: number; sets: { weight: number; reps: number; type?: any; rir?: number }[] }[] {
    const out: { date: number; sets: { weight: number; reps: number; type?: any; rir?: number }[] }[] = [];
    const gym = this.getCurrentGymId();
    const def = this.getDefaultGymId();
    for (const workout of this.getWorkoutHistory()) {
      const ex = workout.exercises.find((e) => sameExercise(e, exerciseId, cableId) && inCurrentGym(workout, e, gym, def));
      if (!ex) continue;
      const sets = ex.sets
        .filter((st) => st.completed && (st.weight > 0 || st.reps > 0))
        .map((st) => ({ weight: st.weight, reps: st.reps, type: st.type, rir: st.rir ?? (typeof st.rpe === 'number' ? Math.max(0, Math.round(10 - st.rpe)) : undefined) }));
      if (sets.length === 0) continue;
      out.push({ date: workout.startTime, sets });
      if (out.length >= n) break;
    }
    return out;
  }

  /** Gimnasio de la última vez que hiciste un ejercicio (en cualquier gimnasio) */
  getLastGymNameForExercise(exerciseId: string): string | undefined {
    const w = this.getWorkoutHistory().find((x) => x.exercises.some((e) => e.exerciseId === exerciseId && e.sets.some((st) => st.completed)));
    return w ? this.getGymName(this.gymOfWorkout(w)) : undefined;
  }

  /** Nota de la última vez (mira las 3 últimas sesiones del ejercicio) */
  getLastNoteForExercise(exerciseId: string): string | undefined {
    let seen = 0;
    for (const workout of this.getWorkoutHistory()) {
      const ex = workout.exercises.find((e) => e.exerciseId === exerciseId && e.sets.some((st) => st.completed));
      if (!ex) continue;
      if (ex.notes?.trim()) return ex.notes.trim();
      if (++seen >= 3) break;
    }
    return undefined;
  }

  // Get detailed information of the last workout for an exercise
  getLastWorkoutForExercise(exerciseId: string): {
    workoutTitle: string;
    date: number;
    sets: { weight: number; reps: number; type?: any }[];
    maxWeight: number;
  } | null {
    const history = this.getWorkoutHistory();
    for (const workout of history) {
      const matchedEx = workout.exercises.find(e => e.exerciseId === exerciseId);
      if (matchedEx && matchedEx.sets && matchedEx.sets.length > 0) {
        const completedSets = matchedEx.sets.filter(s => s.completed && (s.weight > 0 || s.reps > 0));
        if (completedSets.length > 0) {
          const maxWeight = Math.max(...completedSets.map(s => s.weight));
          return {
            workoutTitle: workout.title,
            date: workout.endTime || workout.startTime,
            sets: completedSets.map(s => ({ weight: s.weight, reps: s.reps, type: s.type })),
            maxWeight,
          };
        }
      }
    }
    return null;
  }

  // Get historical sessions for an exercise
  getExerciseHistory(exerciseId: string, limit = 5, cableId?: string | null): {
    workoutTitle: string;
    date: number;
    sets: { weight: number; reps: number; type?: any }[];
    cableName?: string;
  }[] {
    const history = this.getWorkoutHistory();
    const result: { workoutTitle: string; date: number; sets: { weight: number; reps: number; type?: any }[]; cableName?: string }[] = [];
    for (const workout of history) {
      const matchedEx = workout.exercises.find(e => sameExercise(e, exerciseId, cableId));
      if (matchedEx && matchedEx.sets && matchedEx.sets.length > 0) {
        const completedSets = matchedEx.sets.filter(s => s.completed && (s.weight > 0 || s.reps > 0));
        if (completedSets.length > 0) {
          result.push({
            workoutTitle: workout.title,
            date: workout.endTime || workout.startTime,
            sets: completedSets.map(s => ({ weight: s.weight, reps: s.reps, type: s.type })),
            cableName: this.getCableName(matchedEx.cableId),
          });
          if (result.length >= limit) break;
        }
      }
    }
    return result;
  }

  // Has the user completed any workout today?
  hasTrainedToday(): boolean {
    const history = this.getWorkoutHistory();
    if (history.length === 0) return false;
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const todayEnd = todayStart + 86400000;
    return history.some(w => {
      const t = w.endTime || w.startTime;
      return t >= todayStart && t < todayEnd;
    });
  }

  // Current streak in days
  getStreakDays(): number {
    const history = this.getWorkoutHistory();
    if (history.length === 0) return 0;

    const daysWithWorkouts = new Set<string>();
    history.forEach(w => {
      const d = new Date(w.endTime || w.startTime);
      daysWithWorkouts.add(`${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`);
    });

    const now = new Date();
    let streak = 0;
    let checkDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    // If haven't trained today yet, start checking from yesterday so active streak is not broken
    const todayKey = `${checkDate.getFullYear()}-${checkDate.getMonth() + 1}-${checkDate.getDate()}`;
    if (!daysWithWorkouts.has(todayKey)) {
      checkDate.setDate(checkDate.getDate() - 1);
    }

    while (true) {
      const key = `${checkDate.getFullYear()}-${checkDate.getMonth() + 1}-${checkDate.getDate()}`;
      if (daysWithWorkouts.has(key)) {
        streak++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else {
        break;
      }
    }

    return streak;
  }

  // Workouts in current week
  getWeeklyWorkoutCount(): number {
    const history = this.getWorkoutHistory();
    const now = new Date();
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1); // Monday
    const monday = new Date(now.setDate(diff));
    monday.setHours(0, 0, 0, 0);

    return history.filter(w => (w.endTime || w.startTime) >= monday.getTime()).length;
  }

  // Weekly volume in kg
  getWeeklyVolumeKg(): number {
    const history = this.getWorkoutHistory();
    const now = new Date();
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(now.setDate(diff));
    monday.setHours(0, 0, 0, 0);

    return history
      .filter(w => (w.endTime || w.startTime) >= monday.getTime())
      .reduce((sum, w) => sum + (w.totalVolumeKg || 0), 0);
  }

  // Settings
  getSettings(): AppSettings {
    try {
      const data = localStorage.getItem(KEYS.SETTINGS);
      return data ? { ...DEFAULT_SETTINGS, ...JSON.parse(data) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  }

  saveSettings(settings: AppSettings): void {
    try {
      localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
    } catch (e) {
      console.error('Error saving settings', e);
    }
  }

  // User Profile (Body weight, gender, etc.)
  getUserProfile(): UserProfile {
    try {
      const data = localStorage.getItem(KEYS.USER_PROFILE);
      return data ? { ...DEFAULT_PROFILE, ...JSON.parse(data) } : DEFAULT_PROFILE;
    } catch {
      return DEFAULT_PROFILE;
    }
  }

  saveUserProfile(profile: UserProfile): void {
    try {
      localStorage.setItem(KEYS.USER_PROFILE, JSON.stringify({ ...profile, updatedAt: Date.now() }));
    } catch (e) {
      console.error('Error saving user profile', e);
    }
  }

  // ---------- Sincronización ----------
  getTombstones(): Tombstones {
    try {
      const t = JSON.parse(localStorage.getItem(KEYS.DELETED) || '{}');
      return { routines: t.routines || {}, workouts: t.workouts || {}, exercises: t.exercises || {}, body: t.body || {}, gyms: t.gyms || {} };
    } catch {
      return { routines: {}, workouts: {}, exercises: {}, body: {}, gyms: {} };
    }
  }

  private markDeleted(kind: keyof Tombstones, id: string) {
    try {
      const t = this.getTombstones();
      (t[kind] = t[kind] || {})[id] = Date.now();
      localStorage.setItem(KEYS.DELETED, JSON.stringify(t));
    } catch {
      /* nada */
    }
  }

  /** Recalcula los récords desde todo el historial (tras sincronizar o borrar un entreno) */
  rebuildPersonalRecords(): void {
    try {
      const history = [...this.getWorkoutHistory()].sort((a, b) => (a.endTime || a.startTime) - (b.endTime || b.startTime));
      localStorage.setItem(KEYS.PERSONAL_RECORDS, '{}');
      localStorage.setItem(KEYS.CABLE_PRS, '{}');
      history.forEach((w) => this.updatePersonalRecordsFromWorkout(w));
    } catch (e) {
      console.error('Error recalculando récords', e);
    }
  }

  // Export & Import
  exportAllData(): string {
    const data = {
      version: 1,
      exportDate: new Date().toISOString(),
      customExercises: localStorage.getItem(KEYS.CUSTOM_EXERCISES),
      routines: localStorage.getItem(KEYS.ROUTINES),
      workoutHistory: localStorage.getItem(KEYS.WORKOUT_HISTORY),
      personalRecords: localStorage.getItem(KEYS.PERSONAL_RECORDS),
      settings: localStorage.getItem(KEYS.SETTINGS),
      userProfile: localStorage.getItem(KEYS.USER_PROFILE),
      cables: localStorage.getItem(KEYS.CABLES),
      cablePersonalRecords: localStorage.getItem(KEYS.CABLE_PRS),
      deleted: localStorage.getItem(KEYS.DELETED),
      routinesOrderAt: localStorage.getItem(KEYS.ROUTINES_ORDER_AT),
      weekPlan: localStorage.getItem(KEYS.WEEK_PLAN),
      gyms: localStorage.getItem(KEYS.GYMS),
      bodyLog: localStorage.getItem(KEYS.BODY_LOG),
    };
    return JSON.stringify(data, null, 2);
  }

  importAllData(jsonString: string): boolean {
    try {
      const parsed = JSON.parse(jsonString);
      if (parsed.customExercises) localStorage.setItem(KEYS.CUSTOM_EXERCISES, parsed.customExercises);
      if (parsed.routines) localStorage.setItem(KEYS.ROUTINES, parsed.routines);
      if (parsed.workoutHistory) localStorage.setItem(KEYS.WORKOUT_HISTORY, parsed.workoutHistory);
      if (parsed.personalRecords) localStorage.setItem(KEYS.PERSONAL_RECORDS, parsed.personalRecords);
      if (parsed.settings) localStorage.setItem(KEYS.SETTINGS, parsed.settings);
      if (parsed.userProfile) localStorage.setItem(KEYS.USER_PROFILE, parsed.userProfile);
      if (parsed.cables) localStorage.setItem(KEYS.CABLES, parsed.cables);
      if (parsed.cablePersonalRecords) localStorage.setItem(KEYS.CABLE_PRS, parsed.cablePersonalRecords);
      if (parsed.deleted) localStorage.setItem(KEYS.DELETED, parsed.deleted);
      if (parsed.routinesOrderAt) localStorage.setItem(KEYS.ROUTINES_ORDER_AT, parsed.routinesOrderAt);
      if (parsed.weekPlan) localStorage.setItem(KEYS.WEEK_PLAN, parsed.weekPlan);
      if (parsed.gyms) localStorage.setItem(KEYS.GYMS, parsed.gyms);
      if (parsed.bodyLog) localStorage.setItem(KEYS.BODY_LOG, parsed.bodyLog);
      return true;
    } catch {
      return false;
    }
  }

  resetToDefault(): void {
    localStorage.removeItem(KEYS.CUSTOM_EXERCISES);
    localStorage.removeItem(KEYS.ROUTINES);
    localStorage.removeItem(KEYS.WORKOUT_HISTORY);
    localStorage.removeItem(KEYS.ACTIVE_WORKOUT);
    localStorage.removeItem(KEYS.PERSONAL_RECORDS);
    localStorage.removeItem(KEYS.SETTINGS);
    localStorage.removeItem(KEYS.USER_PROFILE);
    localStorage.removeItem(KEYS.CABLES);
    localStorage.removeItem(KEYS.CABLE_PRS);
    localStorage.removeItem(KEYS.WEEK_PLAN);
    localStorage.removeItem(KEYS.GYMS);
    localStorage.removeItem(KEYS.CURRENT_GYM);
    localStorage.removeItem(KEYS.BODY_LOG);
    localStorage.setItem('irontrack_clean_v3', 'true');
  }

  // Ensures any legacy mock workouts, sample PRs, or sample weights are purged completely
  private ensureDataCleaned(): void {
    try {
      if (typeof window === 'undefined') return;
      if (localStorage.getItem('irontrack_clean_v3') === 'true') return;

      // 1. Purge legacy sample workouts
      const historyStr = localStorage.getItem(KEYS.WORKOUT_HISTORY);
      if (historyStr) {
        try {
          const history: CompletedWorkout[] = JSON.parse(historyStr);
          const realWorkouts = history.filter(w => !w.id?.startsWith('hist_sample_'));
          localStorage.setItem(KEYS.WORKOUT_HISTORY, JSON.stringify(realWorkouts));
        } catch {
          localStorage.setItem(KEYS.WORKOUT_HISTORY, JSON.stringify([]));
        }
      } else {
        localStorage.setItem(KEYS.WORKOUT_HISTORY, JSON.stringify([]));
      }

      // 2. Clear sample PRs if user has no real workouts
      const realHistoryStr = localStorage.getItem(KEYS.WORKOUT_HISTORY);
      const realHistory: CompletedWorkout[] = realHistoryStr ? JSON.parse(realHistoryStr) : [];
      if (realHistory.length === 0) {
        localStorage.setItem(KEYS.PERSONAL_RECORDS, JSON.stringify({}));
      }

      // 3. Reset weights in default routines to 0
      const routinesStr = localStorage.getItem(KEYS.ROUTINES);
      if (routinesStr) {
        try {
          const routines: RoutineTemplate[] = JSON.parse(routinesStr);
          const cleanedRoutines = routines.map(r => ({
            ...r,
            exercises: r.exercises.map(e => ({ ...e, defaultWeight: 0 })),
          }));
          localStorage.setItem(KEYS.ROUTINES, JSON.stringify(cleanedRoutines));
        } catch {}
      }

      localStorage.setItem('irontrack_clean_v3', 'true');
    } catch (e) {
      console.error('Error during data cleanup', e);
    }
  }
}

export const storage = new StorageService();
