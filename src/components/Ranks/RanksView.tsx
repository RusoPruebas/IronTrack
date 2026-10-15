import React, { useState } from 'react';
import {
  Trophy,
  Flame,
  Award,
  Zap,
  TrendingUp,
  Settings,
  ChevronRight,
  Shield,
  Dumbbell,
  Target,
  Sparkles,
  Check,
  CheckCircle2,
  HelpCircle,
} from 'lucide-react';
import { storage } from '../../utils/storage';
import { UserProfile, Gender, StrengthRankResult } from '../../types/gym';
import {
  LIFT_BENCHMARKS,
  LiftBenchmark,
  calculateExerciseRank,
  calculateUserXP,
  evaluateAchievements,
  TIER_CONFIG,
} from '../../utils/ranks';
import { calculate1RM } from '../../utils/calculator';
import { computeExerciseRanks, overallRank } from '../../utils/exerciseRanks';
import { AllExerciseRanks } from './AllExerciseRanks';

export const RanksView: React.FC = () => {
  const [profile, setProfile] = useState<UserProfile>(() => storage.getUserProfile());
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editWeight, setEditWeight] = useState(profile.bodyWeight.toString());
  const [editGender, setEditGender] = useState<Gender>(profile.gender);

  // Rank Simulator state
  const [simBenchmarkId, setSimBenchmarkId] = useState<string>(LIFT_BENCHMARKS[0].id);
  const [simWeight, setSimWeight] = useState<number>(85);
  const [simReps, setSimReps] = useState<number>(6);

  const history = storage.getWorkoutHistory();
  const prs = storage.getPersonalRecords();

  const xpDetails = calculateUserXP(history, prs);
  const achievements = evaluateAchievements(history, prs, profile.bodyWeight);

  // Evaluate ranks for the big benchmarks
  const benchmarkResults = LIFT_BENCHMARKS.map((bench) => {
    const pr = prs[bench.defaultExerciseId];
    const bestWeight = pr ? pr.maxWeight : 0;
    const bestReps = pr ? pr.maxWeightReps : 1;
    const rank = calculateExerciseRank(
      bestWeight,
      bestReps,
      bench,
      profile.bodyWeight,
      profile.gender
    );
    return {
      benchmark: bench,
      pr,
      rank,
    };
  });

  // Simulator rank calculation
  const selectedSimBenchmark =
    LIFT_BENCHMARKS.find((b) => b.id === simBenchmarkId) || LIFT_BENCHMARKS[0];
  const simRankResult = calculateExerciseRank(
    simWeight,
    simReps,
    selectedSimBenchmark,
    profile.bodyWeight,
    profile.gender
  );

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const bw = parseFloat(editWeight) || 75;
    const updated: UserProfile = {
      ...profile,
      bodyWeight: Math.max(30, Math.min(250, bw)),
      gender: editGender,
    };
    storage.saveUserProfile(updated);
    setProfile(updated);
    setIsEditingProfile(false);
  };

  // Determine overall dominant tier
  const tierWeights = { principiante: 1, intermedio: 2, avanzado: 3, elite: 4, titan: 5 };
  const validRanks = benchmarkResults.filter((b) => b.rank.current1RM > 0);
  const avgScore =
    validRanks.length > 0
      ? validRanks.reduce((sum, b) => sum + tierWeights[b.rank.tier], 0) / validRanks.length
      : 1;

  const allRanks = computeExerciseRanks(history, storage.getExercises(), profile);
  const overall = overallRank(allRanks);

  let overallTierName = 'Principiante';
  let overallBadge = '🥉';
  if (avgScore >= 4.5) {
    overallTierName = 'Titán';
    overallBadge = '👑';
  } else if (avgScore >= 3.5) {
    overallTierName = 'Élite';
    overallBadge = '💎';
  } else if (avgScore >= 2.5) {
    overallTierName = 'Avanzado';
    overallBadge = '🥇';
  } else if (avgScore >= 1.5) {
    overallTierName = 'Intermedio';
    overallBadge = '🥈';
  }
  if (overall) {
    overallTierName = overall.tierName.split(' ')[0];
    overallBadge = overall.badge;
  }

  return (
    <div className="space-y-6 pb-24 animate-in fade-in duration-200">
      {/* Top Banner: Level & Rank Progression */}
      <div className="relative overflow-hidden bg-gradient-to-br from-neutral-900 via-neutral-900 to-amber-950/40 border border-amber-500/30 rounded-3xl p-5 sm:p-6 shadow-2xl">
        <div className="absolute top-0 right-0 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
          {/* Level & User Title */}
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-neutral-950 flex flex-col items-center justify-center font-black shadow-lg shadow-amber-400/25 border-2 border-amber-300">
                <span className="text-[10px] sm:text-xs uppercase font-mono tracking-wider opacity-80">Nivel</span>
                <span className="text-2xl sm:text-3xl leading-none">{xpDetails.level}</span>
              </div>
              <div className="absolute -bottom-1 -right-1 text-base bg-neutral-900 rounded-full px-1 border border-amber-400/60 shadow">
                {overallBadge}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  {xpDetails.levelTitle}
                </h1>
                <span className="px-2.5 py-0.5 bg-amber-400/20 text-amber-300 border border-amber-400/30 rounded-full text-xs font-bold">
                  Rango {overallTierName}
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                {xpDetails.totalXP.toLocaleString()} XP acumulados · Peso:{' '}
                <span className="text-white font-semibold">{profile.bodyWeight} kg</span> (
                {profile.gender === 'male' ? 'Masculino' : 'Femenino'})
              </p>
            </div>
          </div>

          {/* Edit Profile Button */}
          <button
            onClick={() => setIsEditingProfile(true)}
            className="self-start md:self-center px-3.5 py-2 bg-neutral-800/80 hover:bg-neutral-700 text-neutral-200 hover:text-white rounded-xl text-xs font-semibold border border-neutral-700/80 transition flex items-center gap-1.5 shrink-0"
          >
            <Settings className="w-3.5 h-3.5 text-amber-400" />
            <span>Configurar Peso & Género</span>
          </button>
        </div>

        {/* XP Progress Bar */}
        <div className="mt-5 pt-4 border-t border-neutral-800/80 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-neutral-400 font-medium">Progreso a Nivel {xpDetails.level + 1}</span>
            <span className="font-mono text-amber-400 font-bold">
              {xpDetails.levelProgressPercent}% ({xpDetails.nextLevelXP - xpDetails.currentLevelXP} XP restantes)
            </span>
          </div>
          <div className="w-full bg-neutral-950 h-3 rounded-full overflow-hidden p-0.5 border border-neutral-800">
            <div
              className="h-full bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-300 rounded-full transition-all duration-500 shadow-sm shadow-amber-400/50"
              style={{ width: `${xpDetails.levelProgressPercent}%` }}
            />
          </div>
        </div>

        {/* XP Sources Breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4 text-xs">
          <div className="p-2.5 bg-neutral-950/60 rounded-xl border border-neutral-800/60">
            <span className="text-neutral-500 block text-[10px] uppercase font-mono">Entrenamientos</span>
            <span className="font-mono font-bold text-white">+{xpDetails.breakdown.workoutsXP} XP</span>
          </div>
          <div className="p-2.5 bg-neutral-950/60 rounded-xl border border-neutral-800/60">
            <span className="text-neutral-500 block text-[10px] uppercase font-mono">Series Completas</span>
            <span className="font-mono font-bold text-white">+{xpDetails.breakdown.setsXP} XP</span>
          </div>
          <div className="p-2.5 bg-neutral-950/60 rounded-xl border border-neutral-800/60">
            <span className="text-neutral-500 block text-[10px] uppercase font-mono">Récords (PRs)</span>
            <span className="font-mono font-bold text-amber-400">+{xpDetails.breakdown.prsXP} XP</span>
          </div>
          <div className="p-2.5 bg-neutral-950/60 rounded-xl border border-neutral-800/60">
            <span className="text-neutral-500 block text-[10px] uppercase font-mono">Tonelaje / Volumen</span>
            <span className="font-mono font-bold text-white">+{xpDetails.breakdown.volumeXP} XP</span>
          </div>
        </div>
      </div>

      {/* Edit Profile Modal */}
      {isEditingProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-800">
              <h3 className="text-base font-bold text-white">Configura tus Estándares de Fuerza</h3>
              <button
                onClick={() => setIsEditingProfile(false)}
                className="text-neutral-400 hover:text-white text-xs"
              >
                Cancelar
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-300">
                  Tu Peso Corporal (kg)
                </label>
                <p className="text-[11px] text-neutral-500">
                  Los rangos de fuerza calculan la fuerza relativa en base a tu peso corporal exacto.
                </p>
                <input
                  type="number"
                  step="0.5"
                  min="35"
                  max="250"
                  value={editWeight}
                  onChange={(e) => setEditWeight(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-4 py-2.5 text-sm text-white font-mono outline-none focus:border-amber-400"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-300">
                  Categoría Biológica para Estándares
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditGender('male')}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      editGender === 'male'
                        ? 'bg-amber-400 text-neutral-950 border-amber-400'
                        : 'bg-neutral-950 text-neutral-400 border-neutral-800 hover:text-white'
                    }`}
                  >
                    Masculino
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditGender('female')}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      editGender === 'female'
                        ? 'bg-amber-400 text-neutral-950 border-amber-400'
                        : 'bg-neutral-950 text-neutral-400 border-neutral-800 hover:text-white'
                    }`}
                  >
                    Femenino
                  </button>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditingProfile(false)}
                  className="px-4 py-2 bg-neutral-800 text-neutral-300 rounded-xl text-xs font-medium"
                >
                  Cerrar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 rounded-xl text-xs font-bold transition shadow"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Section 1: Los Grandes Levantamientos (Big Lifts Standards) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
              <Dumbbell className="w-5 h-5 text-amber-400" />
              <span>Rangos de Fuerza en Ejercicios Clave</span>
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Basado en estándares competitivos según tu peso corporal de {profile.bodyWeight} kg.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {benchmarkResults.map(({ benchmark, pr, rank }) => {
            const hasData = rank.current1RM > 0;
            return (
              <div
                key={benchmark.id}
                className="p-4 bg-neutral-900 border border-neutral-800 hover:border-neutral-700/80 rounded-2xl space-y-3 transition group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] uppercase font-mono text-neutral-500 font-semibold">
                      {benchmark.category}
                    </span>
                    <h3 className="text-sm font-bold text-white group-hover:text-amber-400 transition-colors">
                      {benchmark.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5 px-2.5 py-1 bg-neutral-950 rounded-xl border border-neutral-800">
                    <span className="text-sm">{rank.badge}</span>
                    <span className={`text-xs font-bold ${rank.textColor}`}>
                      {rank.tierName}
                    </span>
                  </div>
                </div>

                {/* Numbers */}
                <div className="flex items-baseline justify-between pt-1">
                  <div>
                    <span className="text-[10px] text-neutral-400 block font-mono">1RM ESTIMADO</span>
                    <div className="font-mono text-xl font-black text-white">
                      {hasData ? (
                        <>
                          {rank.current1RM} <span className="text-xs font-normal text-neutral-400">kg</span>
                        </>
                      ) : (
                        <span className="text-xs text-neutral-500 font-sans font-normal">Sin registro</span>
                      )}
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] text-neutral-400 block font-mono">RATIO / PESO</span>
                    <span className="font-mono text-sm font-bold text-amber-400">
                      {hasData ? `${rank.multiplier}× BW` : '—'}
                    </span>
                  </div>
                </div>

                {/* Progress bar to next rank */}
                <div className="space-y-1 pt-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-neutral-400">
                      {rank.nextTierName ? (
                        <>
                          Hacia <span className="text-white font-semibold">{rank.nextTierName}</span> ({rank.nextTierWeight} kg)
                        </>
                      ) : (
                        <span className="text-purple-300 font-semibold">¡Nivel Máximo Legendario!</span>
                      )}
                    </span>
                    <span className="font-mono text-neutral-400 font-bold">
                      {rank.neededKgForNext > 0 ? `+${rank.neededKgForNext} kg` : 'Completado'}
                    </span>
                  </div>

                  <div className="w-full bg-neutral-950 h-2 rounded-full overflow-hidden border border-neutral-800/80">
                    <div
                      className="h-full bg-amber-400 rounded-full transition-all duration-300"
                      style={{ width: `${hasData ? rank.progressPercent : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <AllExerciseRanks ranks={allRanks} />

      {/* Section 2: Simulador Interactivo de Rangos */}
      <div className="p-5 bg-neutral-900 border border-neutral-800 rounded-3xl space-y-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-400 flex items-center justify-center font-bold">
            <Target className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">Simulador / Calculadora de Rango</h3>
            <p className="text-xs text-neutral-400">
              Introduce cualquier peso y repeticiones para descubrir qué rango obtendrías.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-neutral-400">Ejercicio</label>
            <select
              value={simBenchmarkId}
              onChange={(e) => setSimBenchmarkId(e.target.value)}
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
            >
              {LIFT_BENCHMARKS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-neutral-400">Peso Levantado (kg)</label>
            <input
              type="number"
              step="2.5"
              min="10"
              max="400"
              value={simWeight}
              onChange={(e) => setSimWeight(parseFloat(e.target.value) || 0)}
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white font-mono outline-none focus:border-amber-400"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-neutral-400">Repeticiones</label>
            <input
              type="number"
              min="1"
              max="30"
              value={simReps}
              onChange={(e) => setSimReps(parseInt(e.target.value, 10) || 1)}
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white font-mono outline-none focus:border-amber-400"
            />
          </div>
        </div>

        {/* Simulation Output Card */}
        <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-3xl">{simRankResult.badge}</span>
            <div>
              <div className="flex items-center gap-2">
                <span className={`text-base font-extrabold ${simRankResult.textColor}`}>
                  Rango {simRankResult.tierName}
                </span>
                <span className="text-xs font-mono text-neutral-400">
                  ({simRankResult.multiplier}× tu peso de {profile.bodyWeight} kg)
                </span>
              </div>
              <p className="text-xs text-neutral-400 mt-0.5">
                1RM estimado con {simWeight} kg × {simReps} reps ={' '}
                <span className="font-mono font-bold text-white">{simRankResult.current1RM} kg</span>
              </p>
            </div>
          </div>

          <div className="text-right shrink-0">
            {simRankResult.nextTierName && (
              <span className="text-xs text-neutral-400">
                A <span className="text-amber-400 font-bold">{simRankResult.neededKgForNext} kg</span> de{' '}
                <span className="text-white font-semibold">{simRankResult.nextTierName}</span> ({simRankResult.nextTierWeight} kg)
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Section 3: Logros & Insignias (Achievements) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-400" />
              <span>Insignias & Logros de Fuerza</span>
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Desbloquea medallas al superar hitos históricos de entrenamiento y fuerza.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {achievements.map((ach) => (
            <div
              key={ach.id}
              className={`p-4 rounded-2xl border transition-all ${
                ach.unlocked
                  ? 'bg-neutral-900 border-amber-500/40 shadow-lg shadow-amber-500/5'
                  : 'bg-neutral-950/60 border-neutral-800/80 opacity-60'
              }`}
            >
              <div className="flex items-start justify-between">
                <span className="text-2xl">{ach.icon}</span>
                {ach.unlocked ? (
                  <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-full text-[10px] font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    Desbloqueado
                  </span>
                ) : (
                  <span className="text-[10px] font-mono text-neutral-500">
                    {ach.progressText || 'En progreso'}
                  </span>
                )}
              </div>

              <h4 className="text-xs font-bold text-white mt-2">{ach.title}</h4>
              <p className="text-[11px] text-neutral-400 mt-1 leading-relaxed">{ach.description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Section 4: Tabla de Referencia de Estándares Oficiales */}
      <div className="p-5 bg-neutral-900 border border-neutral-800 rounded-3xl space-y-3">
        <div className="flex items-center gap-2 text-white font-bold text-sm">
          <Shield className="w-4 h-4 text-amber-400" />
          <span>Tabla de Estándares de Fuerza para tu Peso ({profile.bodyWeight} kg)</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-neutral-500 border-b border-neutral-800 pb-2 font-mono">
                <th className="py-2">EJERCICIO</th>
                <th className="py-2 text-amber-600">PRINCIPIANTE</th>
                <th className="py-2 text-slate-300">INTERMEDIO</th>
                <th className="py-2 text-amber-400">AVANZADO</th>
                <th className="py-2 text-cyan-400">ÉLITE</th>
                <th className="py-2 text-purple-400">TITÁN</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/40 font-mono">
              {LIFT_BENCHMARKS.map((b) => {
                const m = b.multipliers[profile.gender];
                const bw = profile.bodyWeight;
                return (
                  <tr key={b.id} className="hover:bg-neutral-800/30 transition-colors">
                    <td className="py-2.5 font-sans font-semibold text-white">{b.name}</td>
                    <td className="py-2.5 text-neutral-400">{(bw * m.principiante).toFixed(0)} kg</td>
                    <td className="py-2.5 text-slate-200">{(bw * m.intermedio).toFixed(0)} kg</td>
                    <td className="py-2.5 text-amber-400 font-bold">{(bw * m.avanzado).toFixed(0)} kg</td>
                    <td className="py-2.5 text-cyan-400 font-bold">{(bw * m.elite).toFixed(0)} kg</td>
                    <td className="py-2.5 text-purple-300 font-bold">{(bw * m.titan).toFixed(0)} kg</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
