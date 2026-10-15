export interface Participant {
  id: string;
  name: string;
  avatar: string;
  totalVolumeKg: number;
  totalReps: number;
  totalSets: number;
  isResting: boolean;
  restTimer: number;
  isFinished: boolean;
  connected: boolean;
  lastActivity: number;
  recentSets: {
    id: string;
    exerciseName: string;
    weight: number;
    reps: number;
    volumeKg: number;
    timestamp: number;
  }[];
}

export interface ActivityLog {
  id: string;
  userId: string;
  userName: string;
  type: 'set' | 'reaction' | 'join' | 'finish';
  message: string;
  emoji?: string;
  timestamp: number;
}

export interface CompetitionRoom {
  code: string;
  createdAt: number;
  mode: 'tonnage' | 'reps' | 'freestyle';
  targetExercise?: string;
  participants: Record<string, Participant>;
  logs: ActivityLog[];
}
