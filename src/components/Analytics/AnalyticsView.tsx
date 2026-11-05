import React, { useState } from 'react';
import { Segmented } from '../ui/Sheet';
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
    <div className="space-y-4">
      <h1 className="screen-title pt-1">Progreso</h1>
      <Segmented
        label="Progreso"
        value={subTab}
        onChange={changeSubTab}
        options={[
          { id: 'stats', label: 'Estadísticas' },
          { id: 'ranks', label: 'Rangos' },
        ]}
      />
    </div>
  );

  if (subTab === 'ranks') {
    return (
      <div className="space-y-5 max-w-2xl mx-auto">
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

  const fmtVol = totalVolumeKg >= 10000 ? `${(totalVolumeKg / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} t` : `${totalVolumeKg.toLocaleString('es-ES')} kg`;

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      {subTabs}

      {/* Nivel */}
      <div className="bg-neutral-900 rounded-2xl p-4 flex items-center gap-3.5">
        <span className="w-12 h-12 shrink-0 rounded-[14px] bg-amber-400 text-neutral-950 flex flex-col items-center justify-center">
          <span className="text-[9px] font-bold uppercase leading-none">Nivel</span>
          <span className="font-mono text-xl font-bold leading-none mt-0.5">{xpDetails.level}</span>
        </span>
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[15px] font-semibold text-white truncate">{xpDetails.levelTitle}</span>
            <span className="font-mono text-xs text-amber-400 shrink-0">{xpDetails.totalXP.toLocaleString('es-ES')} XP</span>
          </div>
          <div className="h-1.5 rounded-full bg-neutral-800 overflow-hidden">
            <div className="h-full bg-amber-400 rounded-full" style={{ width: `${xpDetails.levelProgressPercent}%` }} />
          </div>
          <p className="text-xs text-neutral-500">
            {unlockedCount} de {achievements.length} logros · {xpDetails.levelProgressPercent}% para el nivel {xpDetails.level + 1}
          </p>
        </div>
      </div>

      {/* Totales */}
      <div className="grid grid-cols-4 gap-2">
        {[
          [String(totalWorkouts), 'entrenos'],
          [fmtVol, 'volumen'],
          [`${totalHours} h`, 'tiempo'],
          [String(prCount), 'récords'],
        ].map(([v, l]) => (
          <div key={l} className="bg-neutral-900 rounded-xl px-2.5 py-2.5">
            <p className="font-mono text-lg leading-6 font-bold text-white truncate">{v}</p>
            <p className="text-[11px] text-neutral-500">{l}</p>
          </div>
        ))}
      </div>

      <ProgressCharts history={history} />

      {/* Mapa muscular */}
      <section className="bg-neutral-900 rounded-2xl p-4 space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[17px] font-semibold text-white">Músculos trabajados</h2>
          <span className="text-xs text-neutral-500">
            <span className="font-mono text-neutral-300">{totalLoggedSets}</span> series
          </span>
        </div>
        <div className="flex justify-center">
          <MuscleMap mode="heatmap" muscleVolumes={preciseMuscleVolumes} size="md" interactive={true} showLegend={true} showToggle={true} />
        </div>
      </section>

      {/* Récords */}
      <section className="space-y-2">
        <div className="flex items-baseline justify-between px-1">
          <h2 className="section-label">Tus récords</h2>
          <span className="text-xs text-neutral-500">{prList.length}</span>
        </div>
        {prList.length === 0 ? (
          <p className="text-[13px] text-neutral-500 py-4 text-center bg-neutral-900 rounded-2xl">
            Aún no hay récords. Aparecerán cuando levantes más que la vez anterior.
          </p>
        ) : (
          <div className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
            {prList.map((record) => {
              const ex = allExercises.find((e) => e.id === record.exerciseId);
              return (
                <div key={record.exerciseId} className="px-4 py-3 flex items-center gap-3">
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] text-white truncate">{ex ? ex.name : record.exerciseId}</span>
                    <span className="block text-xs text-neutral-500">{record.date}</span>
                  </span>
                  <span className="font-mono text-[15px] font-semibold text-amber-400 shrink-0">
                    {record.maxWeight} kg <span className="text-neutral-500 font-normal">× {record.maxWeightReps}</span>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
