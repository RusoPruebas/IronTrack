import React, { useState, useEffect } from 'react';
import {
  Layers,
  Flame,
  Timer,
  Play,
  Pause,
  RotateCcw,
} from 'lucide-react';
import { calculatePlates, calculate1RM, STANDARD_PLATES } from '../../utils/calculator';
import { sound } from '../../utils/sound';

export const ToolsView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'plates' | '1rm' | 'timer'>('plates');

  // Plate Calculator State
  const [targetWeight, setTargetWeight] = useState(100);
  const [barWeight, setBarWeight] = useState(20);

  // 1RM State
  const [rmWeight, setRmWeight] = useState(80);
  const [rmReps, setRmReps] = useState(6);

  // Standalone Timer State
  const [timerSeconds, setTimerSeconds] = useState(90);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerInitial, setTimerInitial] = useState(90);

  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (timerRunning) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => {
          if (prev <= 1) {
            setTimerRunning(false);
            sound.playTimerDone();
            return 0;
          }
          if (prev <= 4) {
            sound.playTick();
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [timerRunning]);

  const plateResult = calculatePlates(targetWeight, barWeight, STANDARD_PLATES);
  const rmResult = calculate1RM(rmWeight, rmReps);

  const formatTimer = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Header */}
      <div className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
          Herramientas de Gimnasio
        </h1>
        <p className="text-xs text-neutral-400">
          Calculadoras y cronómetros de rendimiento indispensables para tus entrenamientos.
        </p>
      </div>

      {/* Segmented Control Tabs */}
      <div className="flex items-center gap-1 p-1 bg-neutral-900 border border-neutral-800 rounded-2xl">
        <button
          onClick={() => setActiveTab('plates')}
          className={`flex-1 py-2 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 ${
            activeTab === 'plates'
              ? 'bg-amber-400 text-neutral-950 shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Discos</span>
        </button>

        <button
          onClick={() => setActiveTab('1rm')}
          className={`flex-1 py-2 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 ${
            activeTab === '1rm'
              ? 'bg-amber-400 text-neutral-950 shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Flame className="w-3.5 h-3.5" />
          <span>Calculadora 1RM</span>
        </button>

        <button
          onClick={() => setActiveTab('timer')}
          className={`flex-1 py-2 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 ${
            activeTab === 'timer'
              ? 'bg-amber-400 text-neutral-950 shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Timer className="w-3.5 h-3.5" />
          <span>Cronómetro</span>
        </button>
      </div>

      {/* Tab 1: Plate Calculator */}
      {activeTab === 'plates' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="p-5 bg-neutral-900/90 border border-neutral-800 rounded-3xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-400" />
                Cálculo de Barra y Discos
              </h2>
              <span className="text-xs font-mono text-amber-400 font-bold">
                {targetWeight} kg Total
              </span>
            </div>

            {/* Target Weight Controls */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setTargetWeight((w) => Math.max(barWeight, w - 2.5))}
                className="w-12 h-12 bg-neutral-950 border border-neutral-800 hover:bg-neutral-800 text-white font-bold text-xl rounded-2xl transition"
              >
                -
              </button>
              <div className="relative flex-1">
                <input
                  type="number"
                  step="2.5"
                  min={barWeight}
                  value={targetWeight === 0 ? '' : targetWeight}
                  onChange={(e) => setTargetWeight(parseFloat(e.target.value) || 0)}
                  className="w-full h-12 bg-neutral-950 border border-neutral-800 focus:border-amber-400 rounded-2xl px-4 text-center font-mono font-extrabold text-2xl text-white outline-none"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 font-mono text-xs text-neutral-500">
                  kg
                </span>
              </div>
              <button
                onClick={() => setTargetWeight((w) => w + 2.5)}
                className="w-12 h-12 bg-neutral-950 border border-neutral-800 hover:bg-neutral-800 text-white font-bold text-xl rounded-2xl transition"
              >
                +
              </button>
            </div>

            {/* Quick Presets */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {[40, 60, 80, 100, 120, 140, 160, 180, 200].map((w) => (
                <button
                  key={w}
                  onClick={() => setTargetWeight(w)}
                  className={`px-3 py-1 rounded-xl text-xs font-mono font-semibold transition shrink-0 ${
                    targetWeight === w
                      ? 'bg-amber-400 text-neutral-950 font-bold'
                      : 'bg-neutral-800 text-neutral-400 hover:text-white'
                  }`}
                >
                  {w}kg
                </button>
              ))}
            </div>

            {/* Bar Selection */}
            <div>
              <span className="text-xs text-neutral-400 block mb-1.5 font-medium">Barra utilizada</span>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { weight: 20, label: 'Olímpica 20kg' },
                  { weight: 15, label: 'Técnica 15kg' },
                  { weight: 10, label: 'Barra Z 10kg' },
                  { weight: 0, label: 'Multipower 0kg' },
                ].map((b) => (
                  <button
                    key={b.weight}
                    onClick={() => {
                      setBarWeight(b.weight);
                      if (targetWeight < b.weight) setTargetWeight(b.weight);
                    }}
                    className={`py-2 px-1 text-[11px] font-medium rounded-xl text-center transition ${
                      barWeight === b.weight
                        ? 'bg-neutral-800 text-white border border-amber-400/50'
                        : 'bg-neutral-950 text-neutral-500 hover:text-neutral-300'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Visual Bar Sleeve */}
            <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl flex flex-col items-center justify-center min-h-[140px]">
              <div className="flex items-center justify-between w-full text-xs text-neutral-400 mb-3">
                <span>Manga de la barra (un lado)</span>
                <span className="font-mono text-white font-bold">{plateResult.weightPerSide} kg en discos por lado</span>
              </div>

              <div className="flex items-center w-full justify-start overflow-x-auto py-2 px-1">
                <div className="w-8 h-12 bg-neutral-700 rounded-l-md border-r-2 border-neutral-600 flex items-center justify-center shrink-0">
                  <span className="text-[9px] font-mono text-neutral-300 font-bold -rotate-90">BARRA</span>
                </div>
                <div className="relative flex items-center min-w-[200px] h-6 bg-gradient-to-r from-neutral-600 to-neutral-500 rounded-r-sm pr-4">
                  <div className="flex items-center -space-x-1 pl-1">
                    {plateResult.platesPerSide.length === 0 ? (
                      <span className="text-xs text-neutral-500 italic pl-3">Solo barra vacía</span>
                    ) : (
                      plateResult.platesPerSide.map((plate) => {
                        const heightMap: Record<number, string> = {
                          25: 'h-24 w-7',
                          20: 'h-22 w-6',
                          15: 'h-18 w-5',
                          10: 'h-16 w-4.5',
                          5: 'h-14 w-4',
                          2.5: 'h-12 w-3.5',
                          1.25: 'h-10 w-3',
                        };
                        const dim = heightMap[plate.weight] || 'h-16 w-5';

                        return Array.from({ length: plate.countPerSide }).map((_, idx) => (
                          <div
                            key={`${plate.weight}-${idx}`}
                            style={{ backgroundColor: plate.color }}
                            className={`${dim} rounded-sm shadow-md border border-black/30 flex items-center justify-center shrink-0`}
                          >
                            <span
                              style={{ color: plate.labelColor }}
                              className="text-[9px] font-bold font-mono -rotate-90"
                            >
                              {plate.weight}
                            </span>
                          </div>
                        ));
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* List breakdown */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              {plateResult.platesPerSide.map((p) => (
                <div
                  key={p.weight}
                  className="flex items-center justify-between p-2.5 bg-neutral-950 border border-neutral-800 rounded-xl text-xs"
                >
                  <div className="flex items-center gap-2">
                    <div
                      className="w-3.5 h-3.5 rounded-full"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="text-neutral-300 font-medium">Disco {p.weight} kg</span>
                  </div>
                  <span className="font-mono font-bold text-white bg-neutral-900 px-2 py-0.5 rounded border border-neutral-800">
                    × {p.countPerSide} por lado
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: 1RM Calculator */}
      {activeTab === '1rm' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="p-5 bg-neutral-900/90 border border-neutral-800 rounded-3xl space-y-4">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Flame className="w-4 h-4 text-orange-400" />
              Calculadora de Repetición Máxima (1RM)
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Peso Levantado (kg)</label>
                <input
                  type="number"
                  step="2.5"
                  value={rmWeight}
                  onChange={(e) => setRmWeight(parseFloat(e.target.value) || 0)}
                  className="w-full h-11 bg-neutral-950 border border-neutral-800 focus:border-amber-400 rounded-xl px-3 font-mono font-bold text-center text-lg text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Repeticiones (1-20)</label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={rmReps}
                  onChange={(e) => setRmReps(parseInt(e.target.value, 10) || 1)}
                  className="w-full h-11 bg-neutral-950 border border-neutral-800 focus:border-amber-400 rounded-xl px-3 font-mono font-bold text-center text-lg text-white outline-none"
                />
              </div>
            </div>

            {/* Big 1RM Card */}
            <div className="p-4 bg-gradient-to-br from-amber-500/10 via-neutral-950 to-neutral-950 border border-amber-500/30 rounded-2xl text-center space-y-1">
              <span className="text-xs text-amber-400 font-semibold uppercase tracking-wider">
                1RM Teórico Promedio
              </span>
              <div className="font-mono text-4xl font-extrabold text-white tabular-nums">
                {rmResult.average} <span className="text-lg text-neutral-400 font-normal">kg</span>
              </div>
              <p className="text-[11px] text-neutral-500">
                Fórmulas de referencia: Epley ({rmResult.epley}kg), Brzycki ({rmResult.brzycki}kg), Lombardi ({rmResult.lombardi}kg)
              </p>
            </div>

            {/* Percentages Table */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-neutral-300 uppercase tracking-wider block">
                Zonas de Entrenamiento y Reps Estimadas
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {rmResult.percentages.map((p) => {
                  let zone = 'Resistencia';
                  let zoneColor = 'text-blue-400';
                  if (p.percent >= 85) {
                    zone = 'Fuerza';
                    zoneColor = 'text-rose-400';
                  } else if (p.percent >= 70) {
                    zone = 'Hipertrofia';
                    zoneColor = 'text-amber-400';
                  }

                  return (
                    <div
                      key={p.percent}
                      className="p-3 bg-neutral-950 border border-neutral-800 rounded-xl space-y-1 text-center"
                    >
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-neutral-400 font-mono font-semibold">{p.percent}%</span>
                        <span className={`font-semibold ${zoneColor}`}>{zone}</span>
                      </div>
                      <div className="font-mono text-base font-bold text-white tabular-nums">
                        {p.weight} kg
                      </div>
                      <span className="text-[10px] text-neutral-500 block">
                        ~{p.targetReps} reps
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Dedicated Rest Timer / Stopwatch */}
      {activeTab === 'timer' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="p-6 bg-neutral-900/90 border border-neutral-800 rounded-3xl space-y-5 text-center">
            <h2 className="text-base font-bold text-white flex items-center justify-center gap-2">
              <Timer className="w-4 h-4 text-amber-400" />
              Cronómetro de Descanso y Series
            </h2>

            {/* Giant Clock display */}
            <div className="py-6">
              <span className="font-mono text-6xl sm:text-7xl font-black text-amber-400 tracking-tight tabular-nums">
                {formatTimer(timerSeconds)}
              </span>
            </div>

            {/* Controls */}
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => {
                  setTimerRunning(false);
                  setTimerSeconds(timerInitial);
                }}
                className="w-12 h-12 rounded-2xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 flex items-center justify-center transition active:scale-95"
                title="Reiniciar"
              >
                <RotateCcw className="w-5 h-5" />
              </button>

              <button
                onClick={() => setTimerRunning(!timerRunning)}
                className="px-8 h-12 rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-95 text-neutral-950 font-bold text-sm transition flex items-center gap-2 shadow-lg shadow-amber-400/20"
              >
                {timerRunning ? (
                  <>
                    <Pause className="w-5 h-5 fill-current" />
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-5 h-5 fill-current" />
                    <span>Iniciar</span>
                  </>
                )}
              </button>
            </div>

            {/* Preset intervals */}
            <div className="flex items-center justify-center gap-2 flex-wrap pt-2">
              {[30, 45, 60, 90, 120, 180, 240].map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    setTimerInitial(s);
                    setTimerSeconds(s);
                    setTimerRunning(false);
                  }}
                  className={`px-3 py-1.5 rounded-xl font-mono text-xs font-semibold transition ${
                    timerInitial === s
                      ? 'bg-neutral-700 text-white border border-amber-400/50'
                      : 'bg-neutral-950 text-neutral-400 hover:text-white'
                  }`}
                >
                  {s >= 60 ? `${s / 60}m` : `${s}s`}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
