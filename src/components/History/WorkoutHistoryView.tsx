import React, { useState } from 'react';
import {
  Calendar,
  Clock,
  Weight,
  Trophy,
  Trash2,
  Play,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  CheckCircle2,
} from 'lucide-react';
import { CompletedWorkout, ActiveWorkout, WorkoutExercise } from '../../types/gym';
import { storage } from '../../utils/storage';

interface WorkoutHistoryViewProps {
  onStartWorkout: (workout: ActiveWorkout) => void;
}

export const WorkoutHistoryView: React.FC<WorkoutHistoryViewProps> = ({ onStartWorkout }) => {
  const [history, setHistory] = useState<CompletedWorkout[]>(() => storage.getWorkoutHistory());
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('¿Eliminar este entrenamiento del historial?')) {
      storage.deleteWorkoutFromHistory(id);
      setHistory(storage.getWorkoutHistory());
    }
  };

  const handleRepeatWorkout = (workout: CompletedWorkout, e: React.MouseEvent) => {
    e.stopPropagation();

    const activeExercises: WorkoutExercise[] = workout.exercises.map((we) => {
      const sets = we.sets.map((s, idx) => ({
        id: `s_${Date.now()}_${idx + 1}`,
        type: s.type,
        weight: s.weight,
        reps: s.reps,
        completed: false,
        previousWeight: s.weight,
        previousReps: s.reps,
      }));

      return {
        id: `we_${Date.now()}_${we.exerciseId}`,
        exerciseId: we.exerciseId,
        exercise: we.exercise,
        sets,
        notes: we.notes,
        routineNotes: we.routineNotes,
        supersetId: we.supersetId,
        restSeconds: we.restSeconds ?? 90,
        repsMin: we.repsMin,
        repsMax: we.repsMax,
        cableId: we.cableId,
      };
    });

    const newActive: ActiveWorkout = {
      id: `workout_${Date.now()}`,
      title: workout.title,
      startTime: Date.now(),
      exercises: activeExercises,
    };

    storage.saveActiveWorkout(newActive);
    onStartWorkout(newActive);
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Header */}
      <div className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
          Historial de Entrenamientos
        </h1>
        <p className="text-xs text-neutral-400">
          {history.length} sesiones registradas. Revisa tu volumen, duración y récords alcanzados.
        </p>
      </div>

      {history.length === 0 ? (
        <div className="p-12 bg-neutral-900/60 border border-dashed border-neutral-800 rounded-3xl text-center space-y-3">
          <Dumbbell className="w-10 h-10 mx-auto text-neutral-600" />
          <h3 className="text-sm font-bold text-white">No hay entrenamientos guardados todavía</h3>
          <p className="text-xs text-neutral-400 max-w-sm mx-auto">
            Cuando completes una sesión de entrenamiento aparecerá en este registro histórico.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {history.map((workout) => {
            const isExpanded = expandedId === workout.id;
            const date = new Date(workout.endTime);
            const dateStr = date.toLocaleDateString('es-ES', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            });
            const minutes = Math.floor(workout.durationSeconds / 60);

            return (
              <div
                key={workout.id}
                onClick={() => setExpandedId(isExpanded ? null : workout.id)}
                className="bg-neutral-900/90 border border-neutral-800/90 hover:border-neutral-700 rounded-3xl p-5 shadow-lg transition-all cursor-pointer space-y-3"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider block capitalize">
                      {dateStr}
                    </span>
                    <h3 className="text-base font-bold text-white">{workout.title}</h3>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={(e) => handleRepeatWorkout(workout, e)}
                      className="px-3 py-1.5 bg-neutral-800 hover:bg-amber-400 hover:text-neutral-950 text-neutral-200 text-xs font-semibold rounded-xl transition flex items-center gap-1.5"
                      title="Repetir este entrenamiento hoy"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span className="hidden sm:inline">Repetir</span>
                    </button>
                    <button
                      onClick={(e) => handleDelete(workout.id, e)}
                      className="p-1.5 text-neutral-500 hover:text-rose-400 rounded-lg transition"
                      title="Eliminar registro"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <div className="p-1.5 text-neutral-400">
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </div>
                  </div>
                </div>

                {/* Stat pills row */}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="flex items-center gap-1.5 text-neutral-300">
                    <Clock className="w-3.5 h-3.5 text-neutral-500" />
                    <span className="font-mono font-semibold">{minutes} min</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-neutral-300">
                    <Weight className="w-3.5 h-3.5 text-amber-400" />
                    <span className="font-mono font-semibold">{workout.totalVolumeKg.toLocaleString()} kg</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-neutral-300">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="font-mono font-semibold">{workout.totalSets} series</span>
                  </div>
                </div>

                {/* PR Badges if any */}
                {workout.personalRecords && workout.personalRecords.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto py-1">
                    {workout.personalRecords.map((pr, i) => (
                      <span
                        key={i}
                        className="text-[11px] font-mono font-semibold bg-amber-400/10 text-amber-400 border border-amber-400/20 px-2 py-0.5 rounded-lg flex items-center gap-1 shrink-0"
                      >
                        <Trophy className="w-3 h-3" />
                        {pr.exerciseName}: {pr.value}
                      </span>
                    ))}
                  </div>
                )}

                {/* Expandable Exercise Sets Table */}
                {isExpanded && (
                  <div className="pt-3 border-t border-neutral-800 space-y-3 cursor-default" onClick={(e) => e.stopPropagation()}>
                    {workout.notes && (
                      <p className="text-xs text-neutral-400 bg-neutral-950 p-2.5 rounded-xl border border-neutral-800 italic">
                        &quot;{workout.notes}&quot;
                      </p>
                    )}

                    <div className="space-y-2">
                      {workout.exercises.map((we) => (
                        <div key={we.id} className="p-3 bg-neutral-950 rounded-2xl border border-neutral-800/80 space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-white">{we.exercise.name}</span>
                            <span className="text-[11px] text-neutral-400">{we.sets.filter(s => s.completed).length} series</span>
                          </div>

                          <div className="flex flex-wrap gap-2 pt-1">
                            {we.sets.map((s, idx) => {
                              if (!s.completed) return null;
                              return (
                                <span
                                  key={idx}
                                  className="text-[11px] font-mono bg-neutral-900 text-neutral-300 px-2 py-0.5 rounded-lg border border-neutral-800"
                                >
                                  {s.weight}kg × {s.reps}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
