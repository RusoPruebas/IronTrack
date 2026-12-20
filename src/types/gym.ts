export type MuscleGroup =
  | 'pecho'
  | 'espalda'
  | 'hombros'
  | 'biceps'
  | 'triceps'
  | 'cuadriceps'
  | 'isquios'
  | 'gluteos'
  | 'gemelos'
  | 'core'
  | 'antebrazos'
  | 'trapecio'
  | 'cardio';

export type EquipmentType =
  | 'barra'
  | 'mancuernas'
  | 'maquina'
  | 'polea'
  | 'peso_corporal'
  | 'smith'
  | 'kettlebell'
  | 'bandas'
  | 'otro';

export type SetType = 'normal' | 'calentamiento' | 'dropset' | 'fallo';

export interface Exercise {
  id: string;
  name: string;
  category: MuscleGroup;
  secondaryMuscles?: MuscleGroup[];
  equipment: EquipmentType;
  instructions?: string;
  keyCues?: string[];
  commonMistakes?: string[];
  videoUrl?: string; // YouTube URL or Embed URL
  videoYoutubeId?: string; // YouTube Video ID (e.g. 'rT7DgCr-3pg')
  videoTitle?: string;
  isCustom?: boolean;
}

export type Gender = 'male' | 'female';

export interface UserProfile {
  /** Última modificación (para sincronizar entre móviles) */
  updatedAt?: number;
  bodyWeight: number; // in kg (default: 75)
  gender: Gender;
  heightCm?: number;
  experienceMonths?: number;
  name?: string;
}

export type StrengthRankTier =
  | 'principiante' // Novato / Principiante
  | 'intermedio'   // Intermedio
  | 'avanzado'     // Avanzado
  | 'elite'        // Élite
  | 'titan';       // Titán / Leyenda

export interface StrengthRankResult {
  tier: StrengthRankTier;
  tierName: string;
  color: string;
  textColor: string;
  badge: string;
  current1RM: number;
  multiplier: number; // e.g. 1.25x bodyweight
  nextTierName?: string;
  nextTierWeight?: number;
  progressPercent: number; // 0 - 100 towards next tier
  neededKgForNext: number;
}

export interface WorkoutSet {
  id: string;
  type: SetType;
  weight: number; // in kg
  reps: number;
  rpe?: number; // (antiguo) 6-10 esfuerzo percibido
  rir?: number; // Repeticiones en reserva: 0 = al fallo
  completed: boolean;
  previousWeight?: number;
  previousReps?: number;
}

export interface WorkoutExercise {
  id: string;
  exerciseId: string;
  exercise: Exercise;
  sets: WorkoutSet[];
  notes?: string;
  routineNotes?: string; // Notas fijas que vienen de la rutina
  lastNote?: string; // Nota de hoy de la última vez que hiciste el ejercicio (pista)
  /** Primera vez en este gimnasio: nombre del gimnasio del que vienen los pesos de referencia */
  refGym?: string;
  restSeconds?: number;
  repsMin?: number; // Rango objetivo (ej. 8–12)
  repsMax?: number;
  cableId?: string; // Polea concreta usada (solo ejercicios de polea)
  supersetId?: string; // Superserie: mismo id = se hacen seguidos
}

// Una polea/máquina concreta del gimnasio (dos poleas pueden no pesar igual)
export interface CableMachine {
  id: string;
  name: string;
  /** Gimnasio al que pertenece (si falta, el primero) */
  gymId?: string;
}

export interface Gym {
  id: string;
  name: string;
  createdAt: number;
}

/** Registro de peso corporal y medidas (cm) */
export interface BodyEntry {
  id: string;
  date: number;
  weight?: number;
  waist?: number;
  chest?: number;
  arm?: number;
  thigh?: number;
}

export interface ActiveWorkout {
  id: string;
  title: string;
  startTime: number;
  endTime?: number;
  exercises: WorkoutExercise[];
  notes?: string;
  routineSourceId?: string;
  /** Gimnasio donde se hace (si falta, el primero) */
  gymId?: string;
}

export interface CompletedWorkout {
  id: string;
  title: string;
  startTime: number;
  endTime: number;
  durationSeconds: number;
  exercises: WorkoutExercise[];
  totalVolumeKg: number;
  totalSets: number;
  totalReps: number;
  personalRecords: {
    exerciseName: string;
    type: 'weight' | 'reps' | 'volume';
    value: string;
  }[];
  notes?: string;
  routineSourceId?: string;
  gymId?: string;
}

export interface RoutineTemplate {
  id: string;
  title: string;
  /** Última modificación (para sincronizar entre móviles) */
  updatedAt?: number;
  description?: string;
  folder?: string;
  exercises: {
    exerciseId: string;
    targetSets: number;
    defaultReps?: number;
    defaultWeight?: number;
    restSeconds?: number;
    notes?: string;
    repsMin?: number; // Rango objetivo; si solo hay un número, repsMin = repsMax
    repsMax?: number;
    cableId?: string;
    supersetId?: string;
    /** Tipo de cada serie (calentamiento, drop set…). Si falta, todas normales */
    setTypes?: SetType[];
  }[];
  color?: string;
  isPreset?: boolean;
}

export interface PersonalRecord {
  exerciseId: string;
  maxWeight: number; // kg
  maxWeightReps: number;
  maxVolumeSet: number; // weight * reps
  estimatedOneRepMax: number;
  date: string;
}
