import React, { useState } from 'react';
import {
  Trophy,
  Flame,
  Calendar,
  Weight,
  Clock,
  TrendingUp,
  Activity,
  Layers,
  Award,
  Zap,
} from 'lucide-react';
import { storage } from '../../utils/storage';
import { MuscleGroup } from '../../types/gym';
import { MuscleMap } from '../MuscleMap/MuscleMap';
import { calculateUserXP, evaluateAchievements } from '../../utils/ranks';
import { ProgressCharts } from './ProgressCharts';
import { RanksView } from '../Ranks/RanksView';

const SUBTAB_KEY = 'irontrack_progress_subtab';

// Pestaña "Progreso": estadísticas y gráficas + Rangos
export const AnalyticsView: React.FC = () => {
  const [subTab, setSubTab] = useState<'stats' | 'ranks'>(() => {
    try {
      return localStorage.getItem(SUBTAB_KEY) === 'ranks' ? 'ranks' : 'stats';
    } catch {
      return 'stats';
    }
  });
  const changeSubTab = (t: 'stats' | 'ranks') => {
    setSubTab(t);
    try {
      localStorage.setItem(SUBTAB_KEY, t);
    } catch {
      /* ignorar */
    }
  };

  const subTabs = (
    <div className="flex items-center gap-1 p-1 bg-neutral-900 border border-neutral-800 rounded-2xl">
      {(
        [
          ['stats', 'Estadísticas'],
          ['ranks', 'Rangos'],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => changeSubTab(id)}
          className={`flex-1 py-2 text-xs font-bold rounded-xl transition ${
            subTab === id ? 'bg-amber-400 text-neutral-950 shadow-md' : 'text-neutral-400'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (subTab === 'ranks') {
    return (
      <div className="space-y-4">
        {subTabs}
        <RanksView />
      </div>
    );
  }

  return <StatsView subTabs={subTabs} />;
};

const StatsView: React.FC<{ subTabs: React.ReactNode }> = ({ subTabs }) => {
  const history = storage.getWorkoutHistory();
  const prRecords = storage.getPersonalRecords();
  const allExercises = storage.getExercises();
  const profile = storage.getUserProfile();

  const xpDetails = calculateUserXP(history, prRecords);
  const achievements = evaluateAchievements(history, prRecords, profile.bodyWeight);
  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  // Aggregate totals
  const totalWorkouts = history.length;
  const totalVolumeKg = history.reduce((sum, w) => sum + w.totalVolumeKg, 0);
  const totalSeconds = history.reduce((sum, w) => sum + w.durationSeconds, 0);
  const totalHours = Math.round((totalSeconds / 3600) * 10) / 10;
  const prCount = Object.keys(prRecords).length;

  // Precise muscle volume count for anatomical heatmap
  const preciseMuscleVolumes: Partial<Record<MuscleGroup, number>> = {
    pecho: 0,
    espalda: 0,
    hombros: 0,
    biceps: 0,
    triceps: 0,
    cuadriceps: 0,
    isquios: 0,
    gluteos: 0,
    gemelos: 0,
    core: 0,
    antebrazos: 0,
    trapecio: 0,
    cardio: 0,
  };

  // Major group category buckets
  const muscleSetCounts: Record<string, number> = {
    Pecho: 0,
    Espalda: 0,
    Piernas: 0,
    Hombros: 0,
    Brazos: 0,
    Core: 0,
  };

  let totalLoggedSets = 0;

  history.forEach((w) => {
    w.exercises.forEach((we) => {
      const completedSets = we.sets.filter((s) => s.completed).length;
      totalLoggedSets += completedSets;
      const cat = we.exercise.category;

      // Increment primary muscle
      if (preciseMuscleVolumes[cat] !== undefined) {
        preciseMuscleVolumes[cat] = (preciseMuscleVolumes[cat] || 0) + completedSets;
      }

      // Increment secondary muscles with weighted volume (0.5 set impact)
      if (we.exercise.secondaryMuscles) {
        we.exercise.secondaryMuscles.forEach((sec) => {
          if (preciseMuscleVolumes[sec] !== undefined) {
            preciseMuscleVolumes[sec] = (preciseMuscleVolumes[sec] || 0) + Math.round(completedSets * 0.5);
          }
        });
      }

      // Major group category buckets
      if (cat === 'pecho') muscleSetCounts['Pecho'] += completedSets;
      else if (cat === 'espalda') muscleSetCounts['Espalda'] += completedSets;
      else if (['cuadriceps', 'isquios', 'gluteos', 'gemelos'].includes(cat))
        muscleSetCounts['Piernas'] += completedSets;
      else if (cat === 'hombros') muscleSetCounts['Hombros'] += completedSets;
      else if (['biceps', 'triceps', 'antebrazos'].includes(cat))
        muscleSetCounts['Brazos'] += completedSets;
      else if (['core'].includes(cat)) muscleSetCounts['Core'] += completedSets;
    });
  });

  // PR list items
  const prList = Object.values(prRecords).sort((a, b) => b.maxWeight - a.maxWeight);

  return (
    <div className="space-y-5 pb-24 animate-in fade-in duration-200">
      {subTabs}

      {/* Header */}
      <div className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
          Tu progreso
        </h1>
        <p className="text-xs text-neutral-400">
          Gráficas de fuerza y volumen, constancia, músculos trabajados y récords.
        </p>
      </div>

      {/* Gamification & Level Glance */}
      <div className="p-5 bg-gradient-to-r from-neutral-900 via-neutral-900 to-amber-950/40 border border-amber-500/30 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-amber-400 text-neutral-950 flex flex-col items-center justify-center font-black shadow-md shadow-amber-400/20">
            <span className="text-[9px] uppercase font-mono leading-none">Nvl</span>
            <span className="text-xl font-bold leading-none mt-0.5">{xpDetails.level}</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white">{xpDetails.levelTitle}</span>
              <span className="px-2 py-0.5 bg-amber-400/10 text-amber-300 rounded text-[10px] font-bold border border-amber-400/20">
                {xpDetails.totalXP.toLocaleString()} XP
              </span>
            </div>
            <p className="text-xs text-neutral-400 mt-0.5">
              {unlockedCount} de {achievements.length} logros desbloqueados
            </p>
          </div>
        </div>

        <div className="w-full sm:w-48 space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-neutral-400">Progreso Nivel {xpDetails.level + 1}</span>
            <span className="font-mono text-amber-400 font-bold">{xpDetails.levelProgressPercent}%</span>
          </div>
          <div className="w-full bg-neutral-950 h-2 rounded-full overflow-hidden border border-neutral-800">
            <div
              className="bg-amber-400 h-full rounded-full transition-all duration-500"
              style={{ width: `${xpDetails.levelProgressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* 4 Big Overview Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-3xl space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-neutral-400">
            <Calendar className="w-3.5 h-3.5 text-amber-400" />
            <span>Sesiones</span>
          </div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums">
            {totalWorkouts}
          </div>
        </div>

        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-3xl space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-neutral-400">
            <Weight className="w-3.5 h-3.5 text-amber-400" />
            <span>Volumen Total</span>
          </div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums">
            {(totalVolumeKg / 1000).toFixed(1)} <span className="text-xs font-normal text-neutral-400">ton</span>
          </div>
        </div>

        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-3xl space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-neutral-400">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>Tiempo Total</span>
          </div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums">
            {totalHours} <span className="text-xs font-normal text-neutral-400">hrs</span>
          </div>
        </div>

        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-3xl space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-neutral-400">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span>Récords (PR)</span>
          </div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums">
            {prCount}
          </div>
        </div>
      </div>

      {/* Gráficas */}
      <ProgressCharts history={history} />

      {/* MAPA ANATÓMICO DE MÚSCULOS ENTRENADOS (HEATMAP) */}
      <div className="p-5 bg-neutral-900 border border-neutral-800 rounded-3xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-amber-400" />
              <span>Mapa de Músculos Entrenados (Heatmap)</span>
            </h2>
            <p className="text-xs text-neutral-400">
              Visualización anatómica del volumen acumulado por grupo muscular en tus entrenamientos.
            </p>
          </div>
          <span className="text-xs font-mono text-neutral-400 font-semibold">
            {totalLoggedSets} series registradas
          </span>
        </div>

        <div className="flex flex-col lg:flex-row items-center gap-6 pt-2">
          {/* Anatomical Heatmap */}
          <div className="w-full lg:w-auto flex justify-center">
            <MuscleMap
              mode="heatmap"
              muscleVolumes={preciseMuscleVolumes}
              size="md"
              interactive={true}
              showLegend={true}
              showToggle={true}
            />
          </div>

        </div>
      </div>

      {/* Trophy Hall: Personal Records */}
      <div className="p-5 bg-neutral-900 border border-neutral-800 rounded-3xl space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            Vitrina de Récords Personales (PRs)
          </h2>
          <span className="text-xs text-neutral-400 font-mono">{prList.length} récords</span>
        </div>

        {prList.length === 0 ? (
          <p className="text-xs text-neutral-500 py-4 text-center">
            Aún no has registrado récords. Conforme entrenes y levantes más peso aparecerán aquí.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {prList.map((record) => {
              const ex = allExercises.find((e) => e.id === record.exerciseId);
              return (
                <div
                  key={record.exerciseId}
                  className="p-3 bg-neutral-950 border border-neutral-800/80 rounded-2xl flex items-center justify-between"
                >
                  <div className="space-y-0.5 truncate pr-2">
                    <span className="text-xs font-bold text-white truncate block">
                      {ex ? ex.name : record.exerciseId}
                    </span>
                    <span className="text-[10px] text-neutral-500">
                      Fecha: {record.date}
                    </span>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="font-mono text-sm font-bold text-amber-400 block tabular-nums">
                      {record.maxWeight} kg
                    </span>
                    <span className="text-[10px] font-mono text-neutral-400">
                      ({record.maxWeightReps} reps)
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
