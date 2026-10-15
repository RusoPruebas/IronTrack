import React, { useState } from 'react';
import {
  Play,
  Plus,
  Dumbbell,
  Sparkles,
  Edit2,
  Copy,
  Trash2,
  Flame,
  Eye,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  Check,
} from 'lucide-react';
import { RoutineTemplate, ActiveWorkout, WorkoutExercise } from '../../types/gym';
import { storage } from '../../utils/storage';
import { RoutineEditorModal } from './RoutineEditorModal';
import { RoutineDetailModal } from './RoutineDetailModal';
import { buildFromRoutineItem } from '../../utils/workoutBuilder';
import { formatRepRange } from '../../utils/progression';

interface RoutineListViewProps {
  onStartWorkout: (workout: ActiveWorkout) => void;
}

export const RoutineListView: React.FC<RoutineListViewProps> = ({
  onStartWorkout,
}) => {
  const [routines, setRoutines] = useState<RoutineTemplate[]>(() => storage.getRoutines());
  const [selectedFolder, setSelectedFolder] = useState<string>('all');
  const [editingRoutine, setEditingRoutine] = useState<RoutineTemplate | null>(null);
  const [viewingRoutine, setViewingRoutine] = useState<RoutineTemplate | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [sortMode, setSortMode] = useState(false);

  const allExercises = storage.getExercises();

  // Get unique folders
  const folders = Array.from(
    new Set(routines.map((r) => r.folder).filter(Boolean))
  ) as string[];

  const filteredRoutines = routines.filter((r) => {
    if (selectedFolder === 'all') return true;
    return r.folder === selectedFolder;
  });

  // Mover una rutina arriba/abajo dentro de lo que se ve (respeta la carpeta elegida)
  const handleMoveRoutine = (id: string, dir: -1 | 1) => {
    const visible = filteredRoutines;
    const pos = visible.findIndex((r) => r.id === id);
    const other = visible[pos + dir];
    if (pos < 0 || !other) return;
    const next = [...routines];
    const a = next.findIndex((r) => r.id === id);
    const b = next.findIndex((r) => r.id === other.id);
    [next[a], next[b]] = [next[b], next[a]];
    setRoutines(next);
    storage.saveRoutines(next);
  };

  // Start empty workout
  const handleStartEmptyWorkout = () => {
    const newWorkout: ActiveWorkout = {
      id: `workout_${Date.now()}`,
      title: 'Entrenamiento Libre',
      startTime: Date.now(),
      exercises: [],
    };
    storage.saveActiveWorkout(newWorkout);
    onStartWorkout(newWorkout);
  };

  // Start workout from a routine template with exact per-series weights
  const handleStartRoutine = (routine: RoutineTemplate) => {
    const workoutExercises: WorkoutExercise[] = routine.exercises.map((reItem) => {
      const ex = allExercises.find((e) => e.id === reItem.exerciseId) || {
        id: reItem.exerciseId,
        name: 'Ejercicio',
        category: 'pecho' as const,
        equipment: 'barra' as const,
      };
      return buildFromRoutineItem(reItem, ex);
    });

    const newWorkout: ActiveWorkout = {
      id: `workout_${Date.now()}`,
      title: routine.title,
      startTime: Date.now(),
      routineSourceId: routine.id,
      exercises: workoutExercises,
    };

    storage.saveActiveWorkout(newWorkout);
    onStartWorkout(newWorkout);
  };

  // Duplicate routine
  const handleDuplicateRoutine = (routine: RoutineTemplate) => {
    const copy: RoutineTemplate = {
      ...routine,
      id: `routine_${Date.now()}`,
      title: `${routine.title} (Copia)`,
      isPreset: false,
    };
    storage.saveRoutine(copy);
    setRoutines(storage.getRoutines());
  };

  // Delete routine
  const handleDeleteRoutine = (id: string) => {
    if (confirm('¿Eliminar esta rutina? Podrás recrearla cuando quieras.')) {
      storage.deleteRoutine(id);
      setRoutines(storage.getRoutines());
    }
  };

  return (
    <div className="space-y-5 pb-24">
      {/* Top Banner: Free & Unlimited Perks */}
      <div className="p-4 sm:p-5 bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-transparent border border-amber-500/20 rounded-3xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 bg-amber-400/10 px-2.5 py-0.5 rounded-full border border-amber-400/30">
                100% Gratis · Sin Límites
              </span>
              <span className="text-xs text-neutral-400 font-mono">
                {routines.length} rutinas guardadas
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              Tus Rutinas de Entrenamiento
            </h1>
            <p className="text-xs text-neutral-400 max-w-xl">
              Crea todas las rutinas que quieras sin pagar suscripciones. Registra series, descansos y sobrecarga progresiva con pesos anteriores por serie estilo Hevy.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={handleStartEmptyWorkout}
              className="px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-200 text-xs font-bold rounded-2xl border border-neutral-700 hover:border-neutral-600 transition flex items-center gap-2 shadow-sm"
            >
              <Flame className="w-4 h-4 text-amber-400" />
              <span>Entrenamiento Libre</span>
            </button>
            <button
              onClick={() => {
                setEditingRoutine(null);
                setIsEditorOpen(true);
              }}
              className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 active:scale-95 text-neutral-950 text-xs font-bold rounded-2xl shadow-lg shadow-amber-400/20 transition flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Nueva Rutina</span>
            </button>
          </div>
        </div>
      </div>

      {/* Folder Category Horizontal Filters */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        <button
          onClick={() => setSelectedFolder('all')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors shrink-0 ${
            selectedFolder === 'all'
              ? 'bg-white text-neutral-950 font-bold shadow-sm'
              : 'bg-neutral-900 text-neutral-400 hover:text-white hover:bg-neutral-800'
          }`}
        >
          Todas ({routines.length})
        </button>
        {folders.map((folder) => {
          const count = routines.filter((r) => r.folder === folder).length;
          return (
            <button
              key={folder}
              onClick={() => setSelectedFolder(folder)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors shrink-0 ${
                selectedFolder === folder
                  ? 'bg-white text-neutral-950 font-bold shadow-sm'
                  : 'bg-neutral-900 text-neutral-400 hover:text-white hover:bg-neutral-800'
              }`}
            >
              {folder} ({count})
            </button>
          );
        })}
      </div>

      {/* Ordenar rutinas */}
      {routines.length > 1 && (
        <div className="flex items-center justify-between gap-2 -mt-1">
          <p className="text-[11px] text-neutral-500 min-w-0">
            {sortMode ? 'Usa las flechas para colocarlas a tu gusto.' : ''}
          </p>
          <button
            onClick={() => setSortMode((v) => !v)}
            className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
              sortMode
                ? 'bg-amber-400 text-neutral-950'
                : 'bg-neutral-900 text-neutral-300 border border-neutral-800 hover:bg-neutral-800'
            }`}
          >
            {sortMode ? <Check className="w-3.5 h-3.5" /> : <ArrowUpDown className="w-3.5 h-3.5" />}
            {sortMode ? 'Listo' : 'Ordenar'}
          </button>
        </div>
      )}

      {sortMode && (
        <div className="space-y-2">
          {filteredRoutines.map((routine, idx) => (
            <div
              key={routine.id}
              className="flex items-center gap-3 p-3 bg-neutral-900/90 border border-neutral-800 rounded-2xl"
            >
              <span className="w-6 h-6 shrink-0 rounded-lg bg-neutral-800 text-neutral-400 font-mono text-[11px] flex items-center justify-center font-bold">
                {idx + 1}
              </span>
              <span
                className="w-2.5 h-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: routine.color || '#f59e0b' }}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-white truncate">{routine.title}</p>
                <p className="text-[11px] text-neutral-500 truncate">
                  {routine.exercises.length} ejercicios{routine.folder ? ` · ${routine.folder}` : ''}
                </p>
              </div>
              <button
                aria-label="Subir rutina"
                disabled={idx === 0}
                onClick={() => handleMoveRoutine(routine.id, -1)}
                className="p-2 rounded-xl bg-neutral-800 text-neutral-200 hover:bg-neutral-700 disabled:opacity-25"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                aria-label="Bajar rutina"
                disabled={idx === filteredRoutines.length - 1}
                onClick={() => handleMoveRoutine(routine.id, 1)}
                className="p-2 rounded-xl bg-neutral-800 text-neutral-200 hover:bg-neutral-700 disabled:opacity-25"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Routine Cards Grid */}
      <div className={sortMode ? 'hidden' : 'grid grid-cols-1 md:grid-cols-2 gap-4'}>
        {filteredRoutines.map((routine) => {
          return (
            <div
              key={routine.id}
              className="bg-neutral-900/90 border border-neutral-800/80 hover:border-neutral-700/80 rounded-3xl p-5 shadow-lg flex flex-col justify-between space-y-4 group transition-all"
            >
              <div className="space-y-3">
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: routine.color || '#f59e0b' }}
                      />
                      <span className="text-[11px] font-medium text-neutral-400">
                        {routine.folder || 'Mis Rutinas'}
                      </span>
                      {routine.isPreset && (
                        <span className="text-[10px] text-amber-400/90 font-mono font-semibold">
                          Plantilla Pro
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-white group-hover:text-amber-400 transition-colors">
                      {routine.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => setViewingRoutine(routine)}
                      className="p-1.5 text-neutral-400 hover:text-amber-400 hover:bg-neutral-800 rounded-lg transition"
                      title="Ver series y pesos anteriores"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        setEditingRoutine(routine);
                        setIsEditorOpen(true);
                      }}
                      className="p-1.5 text-neutral-500 hover:text-neutral-200 hover:bg-neutral-800 rounded-lg transition"
                      title="Editar rutina"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDuplicateRoutine(routine)}
                      className="p-1.5 text-neutral-500 hover:text-neutral-200 hover:bg-neutral-800 rounded-lg transition"
                      title="Duplicar rutina"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteRoutine(routine.id)}
                      className="p-1.5 text-neutral-500 hover:text-rose-400 hover:bg-neutral-800 rounded-lg transition"
                      title="Eliminar rutina"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {routine.description && (
                  <p className="text-xs text-neutral-400 line-clamp-2 leading-relaxed">
                    {routine.description}
                  </p>
                )}

                {/* Exercises preview with Previous Weights by series */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
                    <span>{routine.exercises.length} Ejercicios:</span>
                    <button
                      onClick={() => setViewingRoutine(routine)}
                      className="text-amber-400/90 hover:underline normal-case font-medium flex items-center gap-1"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Ver pesos anteriores</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {routine.exercises.slice(0, 4).map((re, idx) => {
                      const ex = allExercises.find((e) => e.id === re.exerciseId);
                      const prevSets = storage.getPreviousSetsForExercise(re.exerciseId);

                      return (
                        <div
                          key={idx}
                          className="p-2 bg-neutral-950/60 rounded-xl border border-neutral-800/60 space-y-1"
                        >
                          <div className="flex items-center justify-between text-xs text-neutral-200">
                            <div className="flex items-center gap-1.5 truncate">
                              <span className="font-mono text-[10px] text-neutral-500 w-4">
                                {idx + 1}.
                              </span>
                              <span className="font-semibold truncate">{ex ? ex.name : 'Ejercicio'}</span>
                            </div>
                            <span className="text-[11px] font-mono text-neutral-400 shrink-0 ml-2">
                              {re.targetSets} × {formatRepRange(re.repsMin ?? re.defaultReps, re.repsMax ?? re.defaultReps) || 10}
                            </span>
                          </div>

                          {/* Show previous weights per series */}
                          {prevSets.length > 0 ? (
                            <div className="flex items-center gap-1 flex-wrap pl-5 text-[10px]">
                              <span className="text-neutral-500 font-mono">Última sesión:</span>
                              {prevSets.slice(0, 4).map((s, sI) => (
                                <span
                                  key={sI}
                                  className="font-mono bg-neutral-900 border border-neutral-700/80 px-1.5 py-0.5 rounded text-amber-400 font-semibold"
                                >
                                  S{sI + 1}: {s.weight}kg <span className="text-neutral-400 font-normal">({s.reps})</span>
                                </span>
                              ))}
                              {prevSets.length > 4 && (
                                <span className="text-neutral-500 font-mono text-[9px]">
                                  +{prevSets.length - 4} más
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="pl-5 text-[10px] text-neutral-500 italic">
                              Sin pesos anteriores registrados
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {routine.exercises.length > 4 && (
                      <div className="text-[11px] text-neutral-500 italic pt-0.5">
                        +{routine.exercises.length - 4} ejercicios más...
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-5 gap-2 pt-1">
                <button
                  onClick={() => setViewingRoutine(routine)}
                  className="col-span-2 py-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold text-xs rounded-2xl transition flex items-center justify-center gap-1.5"
                  title="Ver series completas y pesos"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Ver Pesos</span>
                </button>

                <button
                  onClick={() => handleStartRoutine(routine)}
                  className="col-span-3 py-3 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded-2xl transition-all flex items-center justify-center gap-2 active:scale-[0.98] shadow-md shadow-amber-400/20"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Iniciar Rutina</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Routine Detail Modal (Shows full previous series and PRs) */}
      {viewingRoutine && (
        <RoutineDetailModal
          routine={viewingRoutine}
          isOpen={!!viewingRoutine}
          onClose={() => setViewingRoutine(null)}
          onStartRoutine={(r) => {
            setViewingRoutine(null);
            handleStartRoutine(r);
          }}
        />
      )}

      {/* Routine Editor Modal */}
      {isEditorOpen && (
        <RoutineEditorModal
          routine={editingRoutine}
          isOpen={isEditorOpen}
          onClose={() => {
            setIsEditorOpen(false);
            setEditingRoutine(null);
          }}
          onSaved={() => {
            setRoutines(storage.getRoutines());
          }}
        />
      )}
    </div>
  );
};
