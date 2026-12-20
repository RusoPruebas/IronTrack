import React, { useState } from 'react';
import { X, Dumbbell, Trophy, Info, History, ArrowUpRight, Flame, Play, Activity } from 'lucide-react';
import { Exercise } from '../../types/gym';
import { storage, gymDependent } from '../../utils/storage';
import { calculate1RM } from '../../utils/calculator';
import { MuscleMap } from '../MuscleMap/MuscleMap';
import { ExerciseVideoModal } from './ExerciseVideoModal';
import { LIFT_BENCHMARKS, calculateExerciseRank } from '../../utils/ranks';

interface ExerciseDetailModalProps {
  exercise: Exercise;
  isOpen: boolean;
  onClose: () => void;
  onStartWithExercise?: (exercise: Exercise) => void;
}

export const ExerciseDetailModal: React.FC<ExerciseDetailModalProps> = ({
  exercise,
  isOpen,
  onClose,
  onStartWithExercise,
}) => {
  const [activeTab, setActiveTab] = useState<'stats' | 'muscles' | 'video'>('stats');
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  const [ctx, setCtx] = useState<string | null | undefined>(undefined); // undefined = sin elegir (se pone el de ahora)

  if (!isOpen) return null;

  const history = storage.getWorkoutHistory();
  const profile = storage.getUserProfile();

  // Máquinas y poleas: cada polea o gimnasio pesa distinto, así que se ven por separado
  const isCable = exercise.equipment === 'polea';
  const multiGym = storage.getGyms().length > 1;
  const ctxOf = (w: { gymId?: string }, cableId?: string) =>
    isCable ? (cableId ? `c:${cableId}` : 'c:') : `g:${storage.gymOfWorkout(w) || ''}`;
  const ctxLabel = (key: string) => {
    if (key.startsWith('c:')) {
      const id = key.slice(2);
      if (!id) return 'Sin polea';
      const cab = storage.getAllCables().find((c) => c.id === id);
      const gym = multiGym && cab ? storage.getGymName(cab.gymId) : undefined;
      return `${cab?.name || 'Polea'}${gym ? ` · ${gym}` : ''}`;
    }
    return storage.getGymName(key.slice(2)) || 'Gimnasio';
  };
  const ctxCounts = new Map<string, number>();
  if (gymDependent(exercise.equipment)) {
    history.forEach((w) =>
      w.exercises.forEach((e) => {
        if (e.exerciseId === exercise.id && e.sets.some((st) => st.completed)) {
          const k = ctxOf(w, e.cableId);
          ctxCounts.set(k, (ctxCounts.get(k) || 0) + 1);
        }
      })
    );
  }
  const contexts = [...ctxCounts.keys()];
  const showCtx = contexts.length > 1;
  const nowKey = isCable
    ? (() => {
        const c = storage.getLastCableForExercise(exercise.id);
        return c ? `c:${c}` : undefined;
      })()
    : `g:${storage.getCurrentGymId() || ''}`;
  const activeCtx: string | null = !showCtx ? null : ctx !== undefined ? ctx : nowKey && contexts.includes(nowKey) ? nowKey : null;

  const prRecords = storage.getPersonalRecords();
  const pr = activeCtx ? undefined : prRecords[exercise.id];

  // Find past sets for this exercise across workouts
  const pastSetsLog: { date: string; weight: number; reps: number; isPr?: boolean }[] = [];
  history.forEach((w) => {
    const exMatch = w.exercises.find((e) => e.exerciseId === exercise.id && (!activeCtx || ctxOf(w, e.cableId) === activeCtx));
    if (exMatch) {
      const dateStr = new Date(w.endTime).toLocaleDateString('es-ES', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      exMatch.sets.forEach((s) => {
        if (s.completed && s.weight > 0) {
          pastSetsLog.push({
            date: dateStr,
            weight: s.weight,
            reps: s.reps,
          });
        }
      });
    }
  });

  const heaviest = pastSetsLog.reduce<{ weight: number; reps: number } | null>((m, x) => (!m || x.weight > m.weight || (x.weight === m.weight && x.reps > m.reps) ? x : m), null);
  const bestWeight = pr ? pr.maxWeight : heaviest?.weight || 0;
  const bestReps = pr ? pr.maxWeightReps : heaviest?.reps || 8;
  const calc1rm = calculate1RM(bestWeight, bestReps);

  // Check if this exercise matches one of the benchmark lifts for rank
  const matchedBenchmark = LIFT_BENCHMARKS.find(
    (b) => b.defaultExerciseId === exercise.id || exercise.name.toLowerCase().includes(b.name.toLowerCase())
  );
  const rankResult = matchedBenchmark && bestWeight > 0
    ? calculateExerciseRank(bestWeight, bestReps, matchedBenchmark, profile.bodyWeight, profile.gender)
    : null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85  animate-screen">
        <div className="w-full max-w-xl bg-neutral-900 rounded-2xl p-5 shadow-2xl flex flex-col h-[90vh] max-h-[740px] overflow-hidden">
          {/* Header */}
          <div className="flex items-start justify-between pb-3 border-b border-neutral-800">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[11px] text-amber-400 font-semibold uppercase tracking-wider">
                <span>{exercise.category}</span>
                <span>·</span>
                <span className="text-neutral-400">{exercise.equipment.replace('_', ' ')}</span>
                {exercise.isCustom && (
                  <span className="px-1.5 py-0.5 bg-purple-500/20 text-purple-300 rounded text-[10px]">
                    Personalizado
                  </span>
                )}
              </div>
              <h2 className="text-lg font-bold text-white tracking-tight">{exercise.name}</h2>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white flex items-center justify-center transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Sub-Tabs: General / Músculos / Video */}
          <div className="flex items-center gap-2 pt-3 border-b border-neutral-800/80 pb-2">
            <button
              onClick={() => setActiveTab('stats')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 ${
                activeTab === 'stats'
                  ? 'bg-amber-400 text-neutral-950'
                  : 'bg-neutral-800/60 text-neutral-400 hover:text-white'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Fuerza & Récords</span>
            </button>

            <button
              onClick={() => setActiveTab('muscles')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 ${
                activeTab === 'muscles'
                  ? 'bg-amber-400 text-neutral-950'
                  : 'bg-neutral-800/60 text-neutral-400 hover:text-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Mapa Muscular</span>
            </button>

            <button
              onClick={() => setActiveTab('video')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 ${
                activeTab === 'video'
                  ? 'bg-amber-400 text-neutral-950'
                  : 'bg-neutral-800/60 text-neutral-400 hover:text-white'
              }`}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Video & Técnica</span>
            </button>
          </div>

          {/* Tab 1: Stats & 1RM */}
          {activeTab === 'stats' && (
            <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
              {showCtx && (
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                    {isCable ? 'Cada polea pesa distinto' : 'Cada gimnasio pesa distinto'}
                  </span>
                  <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-1">
                    {[null, ...contexts].map((k) => (
                      <button
                        key={k ?? 'all'}
                        onClick={() => setCtx(k)}
                        aria-pressed={activeCtx === k}
                        className={`shrink-0 h-8 px-3 rounded-full text-[13px] font-semibold ${activeCtx === k ? 'bg-white text-neutral-950' : 'bg-neutral-800 text-neutral-300'}`}
                      >
                        {k === null ? 'Todas' : ctxLabel(k)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {/* Strength Rank Card if applicable */}
              {rankResult && (
                <div className={`p-4 bg-neutral-900 ${rankResult.color.split(' ').filter((c) => c.startsWith('border-')).join(' ')} border rounded-2xl flex items-center justify-between`}>
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-mono tracking-wider text-neutral-400">
                      Rango de Fuerza del Ejercicio
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-2xl">{rankResult.badge}</span>
                      <span className={`text-base font-bold ${rankResult.textColor}`}>
                        {rankResult.tierName}
                      </span>
                      <span className="text-xs text-neutral-400">
                        ({rankResult.multiplier}× peso corporal)
                      </span>
                    </div>
                    {rankResult.nextTierName && (
                      <p className="text-[11px] text-neutral-400">
                        A {rankResult.neededKgForNext} kg de <span className="text-white font-semibold">{rankResult.nextTierName}</span> ({rankResult.nextTierWeight} kg)
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-bold text-amber-400">{rankResult.progressPercent}%</span>
                    <div className="w-20 bg-neutral-800 h-2 rounded-full mt-1 overflow-hidden">
                      <div className="bg-amber-400 h-full rounded-full" style={{ width: `${rankResult.progressPercent}%` }} />
                    </div>
                  </div>
                </div>
              )}

              {/* PR & 1RM Highlight Box */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-neutral-400">
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    <span>Récord Personal (PR)</span>
                  </div>
                  <div className="font-mono text-2xl font-bold text-white tabular-nums">
                    {bestWeight > 0 ? (
                      <>
                        {bestWeight} <span className="text-xs font-normal text-neutral-400">kg</span>
                        <span className="text-xs text-amber-400 ml-2 font-sans font-medium">({bestReps} reps)</span>
                      </>
                    ) : (
                      <span className="text-sm text-neutral-500 font-sans">Sin registros aún</span>
                    )}
                  </div>
                </div>

                <div className="p-3.5 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-neutral-400">
                    <Flame className="w-3.5 h-3.5 text-orange-400" />
                    <span>1RM Estimado</span>
                  </div>
                  <div className="font-mono text-2xl font-bold text-amber-400 tabular-nums">
                    {calc1rm.average > 0 ? (
                      <>
                        ~{calc1rm.average} <span className="text-xs font-normal text-neutral-400">kg</span>
                      </>
                    ) : (
                      <span className="text-sm text-neutral-500 font-sans">—</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Form instructions preview */}
              {exercise.instructions && (
                <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-neutral-300">
                    <div className="flex items-center gap-2 uppercase tracking-wider">
                      <Info className="w-4 h-4 text-amber-400" />
                      <span>Instrucciones Breves</span>
                    </div>
                    <button
                      onClick={() => setIsVideoModalOpen(true)}
                      className="text-amber-400 hover:underline text-[11px] flex items-center gap-1"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Ver Video</span>
                    </button>
                  </div>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    {exercise.instructions}
                  </p>
                </div>
              )}

              {/* 1RM Percentage Table */}
              {calc1rm.percentages.length > 0 && (
                <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-neutral-300">
                    <span className="uppercase tracking-wider">Porcentajes de Carga (1RM)</span>
                    <span className="font-mono text-neutral-400 text-[11px]">Base: {calc1rm.average} kg</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {calc1rm.percentages.slice(0, 4).map((p) => (
                      <div
                        key={p.percent}
                        className="p-2 bg-neutral-900 border border-neutral-800/80 rounded-xl text-center"
                      >
                        <span className="text-[10px] text-neutral-400 block">{p.percent}% ({p.targetReps} reps)</span>
                        <span className="font-mono font-bold text-xs text-white tabular-nums">
                          {p.weight} kg
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Historical Logs */}
              <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-neutral-300 uppercase tracking-wider">
                  <History className="w-4 h-4 text-neutral-400" />
                  <span>Historial de Series Recientes ({pastSetsLog.length})</span>
                </div>

                {pastSetsLog.length === 0 ? (
                  <p className="text-xs text-neutral-500 py-2">
                    Aún no has registrado series para este ejercicio. Al completar un entrenamiento aparecerán aquí.
                  </p>
                ) : (
                  <div className="divide-y divide-neutral-900 max-h-40 overflow-y-auto pr-1">
                    {pastSetsLog.slice(0, 8).map((log, idx) => (
                      <div key={idx} className="flex items-center justify-between py-2 text-xs">
                        <span className="text-neutral-400">{log.date}</span>
                        <span className="font-mono font-bold text-white tabular-nums">
                          {log.weight} kg × {log.reps} reps
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 2: Muscles Map */}
          {activeTab === 'muscles' && (
            <div className="flex-1 overflow-y-auto py-3 space-y-3 pr-1">
              <MuscleMap
                primaryMuscle={exercise.category}
                secondaryMuscles={exercise.secondaryMuscles || []}
                mode="highlight"
                size="md"
              />

              <div className="p-3.5 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-2">
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                  Análisis Muscular de {exercise.name}
                </h4>
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-neutral-300">
                    <span className="text-neutral-400">Grupo Principal:</span>
                    <span className="font-bold text-amber-400 capitalize">{exercise.category}</span>
                  </div>
                  {exercise.secondaryMuscles && exercise.secondaryMuscles.length > 0 && (
                    <div className="flex items-center justify-between text-neutral-300">
                      <span className="text-neutral-400">Grupos Secundarios:</span>
                      <span className="font-medium text-sky-400 capitalize">
                        {exercise.secondaryMuscles.join(', ')}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-neutral-300">
                    <span className="text-neutral-400">Equipamiento:</span>
                    <span className="font-medium text-white capitalize">{exercise.equipment.replace('_', ' ')}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Video Demonstration & Cues */}
          {activeTab === 'video' && (
            <div className="flex-1 overflow-y-auto py-3 space-y-3 pr-1">
              <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white">Video de Técnica y Guía Paso a Paso</h4>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Aprende la biomecánica correcta y evita lesiones.
                  </p>
                </div>
                <button
                  onClick={() => setIsVideoModalOpen(true)}
                  className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded-xl transition flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Reproducir Video</span>
                </button>
              </div>

              {exercise.instructions && (
                <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-neutral-300 uppercase tracking-wider">
                    <Info className="w-4 h-4 text-amber-400" />
                    <span>Ejecución Paso a Paso</span>
                  </div>
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    {exercise.instructions}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Footer */}
          <div className="pt-3 border-t border-neutral-800 flex items-center justify-between gap-2">
            <button
              onClick={() => setIsVideoModalOpen(true)}
              className="px-3 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white text-xs font-medium rounded-xl transition flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current text-amber-400" />
              <span>Ver Video</span>
            </button>

            <div className="flex items-center gap-2">
              {onStartWithExercise && (
                <button
                  onClick={() => {
                    onStartWithExercise(exercise);
                    onClose();
                  }}
                  className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-md"
                >
                  <span>Entrenar este Ejercicio</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={onClose}
                className="px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-medium rounded-xl transition"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Video Modal */}
      {isVideoModalOpen && (
        <ExerciseVideoModal
          exercise={exercise}
          isOpen={isVideoModalOpen}
          onClose={() => setIsVideoModalOpen(false)}
        />
      )}
    </>
  );
};

