import React, { useState } from 'react';
import { X, Layers, RotateCcw } from 'lucide-react';
import { calculatePlates, STANDARD_PLATES } from '../../utils/calculator';

interface PlateCalculatorModalProps {
  initialWeight?: number;
  isOpen: boolean;
  onClose: () => void;
  onSelectWeight?: (weight: number) => void;
}

export const PlateCalculatorModal: React.FC<PlateCalculatorModalProps> = ({
  initialWeight = 60,
  isOpen,
  onClose,
  onSelectWeight,
}) => {
  const [targetWeight, setTargetWeight] = useState<number>(initialWeight);
  const [barWeight, setBarWeight] = useState<number>(20);

  if (!isOpen) return null;

  const result = calculatePlates(targetWeight, barWeight, STANDARD_PLATES);

  const quickWeights = [40, 60, 80, 100, 120, 140, 160, 180, 200];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-lg bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-neutral-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white tracking-tight">Calculadora de Discos</h2>
              <p className="text-xs text-neutral-400">Distribución exacta de peso por cada lado</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto py-4 space-y-5">
          {/* Target Weight Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-neutral-400">
              <span>Peso objetivo total</span>
              <span className="font-mono text-amber-400 font-semibold">{targetWeight} kg</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setTargetWeight(prev => Math.max(barWeight, prev - 2.5))}
                className="w-11 h-11 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-lg font-bold text-white flex items-center justify-center active:scale-95 transition"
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
                  className="w-full h-11 bg-neutral-950 border border-neutral-700 focus:border-amber-400 rounded-xl px-4 text-center font-mono font-bold text-xl text-white outline-none"
                  placeholder="60"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-neutral-500">kg</span>
              </div>
              <button
                onClick={() => setTargetWeight(prev => prev + 2.5)}
                className="w-11 h-11 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-lg font-bold text-white flex items-center justify-center active:scale-95 transition"
              >
                +
              </button>
            </div>

            {/* Quick chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto py-1 text-xs">
              {quickWeights.map((w) => (
                <button
                  key={w}
                  onClick={() => setTargetWeight(w)}
                  className={`px-2.5 py-1 rounded-lg font-mono font-medium transition-colors shrink-0 ${
                    targetWeight === w
                      ? 'bg-amber-400 text-neutral-950 font-bold'
                      : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                  }`}
                >
                  {w}kg
                </button>
              ))}
            </div>
          </div>

          {/* Barbell Weight Selection */}
          <div className="space-y-1.5">
            <span className="text-xs text-neutral-400">Peso de la barra</span>
            <div className="grid grid-cols-4 gap-2">
              {[
                { weight: 20, label: 'Olímpica 20kg' },
                { weight: 15, label: 'Técnica 15kg' },
                { weight: 10, label: 'Barra Z 10kg' },
                { weight: 0, label: 'Máquina 0kg' },
              ].map((bar) => (
                <button
                  key={bar.weight}
                  onClick={() => {
                    setBarWeight(bar.weight);
                    if (targetWeight < bar.weight) setTargetWeight(bar.weight);
                  }}
                  className={`py-2 px-2 rounded-xl text-xs font-medium text-center transition-all ${
                    barWeight === bar.weight
                      ? 'bg-neutral-700 text-white border border-amber-400/50 shadow-sm'
                      : 'bg-neutral-800/80 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200 border border-transparent'
                  }`}
                >
                  {bar.label}
                </button>
              ))}
            </div>
          </div>

          {/* Visual Barbell Representation */}
          <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl flex flex-col items-center justify-center min-h-[140px]">
            <div className="text-xs text-neutral-400 mb-3 font-medium flex items-center justify-between w-full">
              <span>Manga de la barra (un lado)</span>
              <span className="font-mono text-neutral-300 font-semibold">{result.weightPerSide} kg en discos</span>
            </div>

            {/* Graphic Barbell Sleeve */}
            <div className="flex items-center w-full justify-start overflow-x-auto py-3 px-2">
              {/* Collar / Center bar */}
              <div className="w-8 h-12 bg-neutral-700 rounded-l-md border-r-2 border-neutral-600 flex items-center justify-center shrink-0">
                <span className="text-[9px] font-mono text-neutral-300 font-bold -rotate-90">BARRA</span>
              </div>
              {/* Sleeve shaft */}
              <div className="relative flex items-center min-w-[200px] h-6 bg-gradient-to-r from-neutral-600 to-neutral-500 rounded-r-sm pr-4">
                {/* Discs stacked from inside to outside */}
                <div className="flex items-center -space-x-1 pl-1">
                  {result.platesPerSide.length === 0 ? (
                    <span className="text-xs text-neutral-400 italic pl-3">Solo la barra vacía</span>
                  ) : (
                    result.platesPerSide.map((plate) => {
                      // Height based on weight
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
                          className={`${dim} rounded-sm shadow-md border border-black/30 flex items-center justify-center shrink-0 transition-all hover:scale-105`}
                          title={`${plate.weight} kg`}
                        >
                          <span
                            style={{ color: plate.labelColor }}
                            className="text-[9px] font-bold font-mono -rotate-90 leading-none"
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

            {/* Remainder warning if cannot reach target exactly */}
            {result.remainder > 0 && (
              <p className="text-xs text-amber-400 mt-2 font-mono">
                ⚠️ Faltan {result.remainder} kg (se necesitan micro-discos menores a 1.25kg)
              </p>
            )}
          </div>

          {/* Detailed Plates List Per Side */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
              Discos a colocar POR LADO:
            </span>
            {result.platesPerSide.length === 0 ? (
              <p className="text-xs text-neutral-500">No se requieren discos para el peso seleccionado.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {result.platesPerSide.map((p) => (
                  <div
                    key={p.weight}
                    className="flex items-center justify-between p-2.5 bg-neutral-800/60 rounded-xl border border-neutral-700/50"
                  >
                    <div className="flex items-center gap-2">
                      <div
                        className="w-4 h-4 rounded-full border border-black/20"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="text-xs font-medium text-neutral-200">
                        Disco {p.weight} kg
                      </span>
                    </div>
                    <span className="text-xs font-mono font-bold text-white bg-neutral-900 px-2 py-0.5 rounded-lg border border-neutral-700">
                      × {p.countPerSide} ({p.totalPlates} total)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-neutral-800 flex items-center justify-end gap-3">
          {onSelectWeight && (
            <button
              onClick={() => {
                onSelectWeight(result.actualWeight);
                onClose();
              }}
              className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 active:scale-95 text-neutral-950 font-bold text-xs rounded-xl transition"
            >
              Aplicar {result.actualWeight} kg
            </button>
          )}
          <button
            onClick={onClose}
            className="px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-medium rounded-xl transition"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
