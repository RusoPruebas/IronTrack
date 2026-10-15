import React from 'react';
import { X, Play, Dumbbell, History, Trophy, Clock, Check } from 'lucide-react';
import { RoutineTemplate } from '../../types/gym';
import { storage } from '../../utils/storage';
import { formatRepRange } from '../../utils/progression';
import { cableFilterFor } from '../../utils/workoutBuilder';

interface RoutineDetailModalProps {
  routine: RoutineTemplate | null;
  isOpen: boolean;
  onClose: () => void;
  onStartRoutine: (routine: RoutineTemplate) => void;
}

export const RoutineDetailModal: React.FC<RoutineDetailModalProps> = ({
  routine,
  isOpen,
  onClose,
  onStartRoutine,
}) => {
  if (!isOpen || !routine) return null;

  const allExercises = storage.getExercises();
  const prs = storage.getPersonalRecords();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-neutral-900 border border-neutral-800 rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-neutral-800 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: routine.color || '#f59e0b' }}
              />
              <span className="text-xs font-semibold text-neutral-400">
                {routine.folder || 'Mis Rutinas'}
              </span>
              {routine.isPreset && (
                <span className="text-[10px] text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-full font-mono font-semibold">
                  Plantilla
                </span>
              )}
            </div>
            <h2 className="text-xl font-black text-white tracking-tight">
              {routine.title}
            </h2>
            {routine.description && (
              <p className="text-xs text-neutral-400 leading-relaxed">
                {routine.description}
              </p>
            )}
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white flex items-center justify-center transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Exercises list with Series Breakdown and Previous Weights */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-neutral-400 uppercase tracking-wider">
            <span>{routine.exercises.length} Ejercicios Planificados</span>
            <span className="text-amber-400/90 lowercase text-[11px] font-normal">
              Pesos de tu última sesión
            </span>
          </div>

          <div className="space-y-3">
            {routine.exercises.map((reItem, index) => {
              const ex = allExercises.find((e) => e.id === reItem.exerciseId);
              const cableId = ex?.equipment === 'polea' ? reItem.cableId ?? storage.getLastCableForExercise(reItem.exerciseId) : undefined;
              const prevSets = ex
                ? storage.getPreviousSetsForExercise(reItem.exerciseId, cableFilterFor(ex, cableId))
                : storage.getPreviousSetsForExercise(reItem.exerciseId);
              const cableName = storage.getCableName(cableId);
              const repsLabel = formatRepRange(reItem.repsMin ?? reItem.defaultReps, reItem.repsMax ?? reItem.defaultReps) || '10';
              const lastWorkout = storage.getLastWorkoutForExercise(reItem.exerciseId);
              const pr = cableId ? storage.getRecordFor(reItem.exerciseId, cableId) : prs[reItem.exerciseId];

              return (
                <div
                  key={index}
                  className="p-3.5 bg-neutral-950 border border-neutral-800/80 rounded-2xl space-y-2.5"
                >
                  {/* Exercise Title & Tags */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 truncate">
                      <span className="w-6 h-6 rounded-lg bg-neutral-800 text-neutral-300 font-mono text-xs flex items-center justify-center font-bold shrink-0">
                        {index + 1}
                      </span>
                      <div className="truncate">
                        <h4 className="text-sm font-bold text-white truncate">
                          {ex ? ex.name : 'Ejercicio'}
                        </h4>
                        <div className="flex items-center gap-1.5 text-[10px] text-neutral-500 capitalize">
                          <span>{ex?.category || 'pecho'}</span>
                          <span>·</span>
                          <span>{ex?.equipment || 'barra'}</span>
                          {reItem.restSeconds && (
                            <>
                              <span>·</span>
                              <span className="flex items-center gap-0.5 text-neutral-400">
                                <Clock className="w-2.5 h-2.5" />
                                {reItem.restSeconds}s descanso
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {pr && (
                      <div className="shrink-0 flex items-center gap-1 text-[11px] font-bold text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-lg border border-amber-400/20">
                        <Trophy className="w-3 h-3" />
                        <span>PR {pr.maxWeight} kg</span>
                      </div>
                    )}
                  </div>

                  {reItem.notes && (
                    <p className="text-[11px] text-amber-200/90 bg-amber-400/5 border border-amber-400/15 rounded-xl px-2.5 py-1.5">
                      📝 {reItem.notes}
                    </p>
                  )}

                  {/* Previous Sets Table */}
                  <div className="pt-1">
                    {prevSets.length > 0 ? (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-mono text-neutral-400 flex items-center justify-between">
                          <span>
                            {reItem.targetSets} series × {repsLabel} reps
                            {cableName && <span className="text-sky-400"> · {cableName}</span>}
                          </span>
                          {lastWorkout && (
                            <span className="text-neutral-500">
                              Última sesión: {new Date(lastWorkout.date).toLocaleDateString('es-ES')}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                          {Array.from({ length: reItem.targetSets }).map((_, sIdx) => {
                            const prevSet = prevSets[sIdx] || (prevSets.length > 0 ? prevSets[prevSets.length - 1] : null);
                            return (
                              <div
                                key={sIdx}
                                className="p-2 bg-neutral-900 border border-neutral-800 rounded-xl flex items-center justify-between text-xs"
                              >
                                <span className="font-mono text-neutral-400 text-[11px]">
                                  S{sIdx + 1}
                                </span>
                                {prevSet ? (
                                  <span className="font-mono font-bold text-amber-400 text-xs">
                                    {prevSet.weight} kg <span className="text-[10px] text-neutral-400 font-normal">× {prevSet.reps}</span>
                                  </span>
                                ) : (
                                  <span className="font-mono text-neutral-600 text-xs">—</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="p-2.5 bg-neutral-900/60 rounded-xl border border-neutral-800/60 flex items-center justify-between text-xs text-neutral-400">
                        <span>Sin registros previos para este ejercicio</span>
                        <span className="font-mono font-semibold text-neutral-300">
                          {reItem.targetSets} series × {repsLabel} reps{cableName ? ` · ${cableName}` : ''}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Start Workout Action */}
        <div className="pt-2 sticky bottom-0 bg-neutral-900 pb-1">
          <button
            onClick={() => {
              onClose();
              onStartRoutine(routine);
            }}
            className="w-full h-12 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-sm rounded-2xl shadow-xl shadow-amber-400/20 active:scale-[0.98] transition flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Iniciar este Entrenamiento Ahora</span>
          </button>
        </div>
      </div>
    </div>
  );
};
