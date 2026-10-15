import React, { useState } from 'react';
import { MuscleGroup } from '../../types/gym';
import { Info, Flame, Eye } from 'lucide-react';

interface MuscleMapProps {
  primaryMuscle?: MuscleGroup;
  secondaryMuscles?: MuscleGroup[];
  muscleVolumes?: Partial<Record<MuscleGroup, number>>;
  mode?: 'highlight' | 'heatmap';
  size?: 'sm' | 'md' | 'lg';
  interactive?: boolean;
  onSelectMuscle?: (muscle: MuscleGroup) => void;
  showLegend?: boolean;
  showToggle?: boolean;
}

const MUSCLE_NAMES: Record<MuscleGroup, string> = {
  pecho: 'Pectoral (Pecho)',
  espalda: 'Dorsal y Espalda',
  hombros: 'Deltoides (Hombros)',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  cuadriceps: 'Cuádriceps',
  isquios: 'Isquiosurales (Femorales)',
  gluteos: 'Glúteos',
  gemelos: 'Gemelos / Pantorrillas',
  core: 'Abdominales y Core',
  antebrazos: 'Antebrazos',
  trapecio: 'Trapecio',
  cardio: 'Cardio / Sistema Cardiovascular',
};

export const MuscleMap: React.FC<MuscleMapProps> = ({
  primaryMuscle,
  secondaryMuscles = [],
  muscleVolumes = {},
  mode = 'highlight',
  size = 'md',
  interactive = true,
  onSelectMuscle,
  showLegend = true,
  showToggle = true,
}) => {
  const [activeView, setActiveView] = useState<'both' | 'front' | 'back'>(
    size === 'sm' ? 'front' : 'both'
  );
  const [hoveredMuscle, setHoveredMuscle] = useState<MuscleGroup | null>(null);

  // Helper to get fill color for a muscle
  const getMuscleColor = (muscle: MuscleGroup): string => {
    if (mode === 'highlight') {
      if (primaryMuscle === muscle) return '#f59e0b'; // Vivid amber primary
      if (secondaryMuscles.includes(muscle)) return '#38bdf8'; // Sky blue secondary
      return '#262626'; // Default dark neutral
    }

    // Heatmap mode
    const sets = muscleVolumes[muscle] || 0;
    if (sets === 0) return '#262626';
    if (sets <= 3) return '#10b981'; // Green (1-3 sets)
    if (sets <= 7) return '#f59e0b'; // Amber (4-7 sets)
    if (sets <= 12) return '#f97316'; // Orange (8-12 sets)
    return '#ef4444'; // Red (13+ sets)
  };

  const getMuscleOpacity = (muscle: MuscleGroup): number => {
    if (mode === 'highlight') {
      if (primaryMuscle === muscle) return 1;
      if (secondaryMuscles.includes(muscle)) return 0.85;
      return 0.35;
    }
    const sets = muscleVolumes[muscle] || 0;
    return sets > 0 ? 0.95 : 0.35;
  };

  const handleMuscleClick = (m: MuscleGroup) => {
    if (interactive && onSelectMuscle) {
      onSelectMuscle(m);
    }
  };

  // En móvil, con las dos vistas a la vez, las figuras se encogen para caber en la tarjeta
  const scaleClass =
    size === 'sm'
      ? 'w-36 h-48'
      : size === 'lg'
      ? 'w-40 h-52 sm:w-80 sm:h-96'
      : 'w-32 h-44 min-[400px]:w-40 min-[400px]:h-56 sm:w-52 sm:h-72';

  return (
    <div className="w-full max-w-full flex flex-col items-center bg-neutral-950/70 border border-neutral-800/80 rounded-2xl p-3 sm:p-4 select-none overflow-hidden">
      {/* Controls & View Toggles */}
      {showToggle && (
        <div className="flex items-center justify-between w-full mb-3 gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-neutral-400">
            <Flame className="w-3.5 h-3.5 text-amber-400" />
            <span>Mapa Muscular</span>
          </div>
          <div className="flex items-center bg-neutral-900 border border-neutral-800 rounded-xl p-0.5 text-[10px] font-medium text-neutral-400">
            <button
              onClick={() => setActiveView('front')}
              className={`px-2 py-1 rounded-lg transition ${
                activeView === 'front' ? 'bg-amber-400 text-neutral-950 font-bold' : 'hover:text-white'
              }`}
            >
              Frente
            </button>
            <button
              onClick={() => setActiveView('back')}
              className={`px-2 py-1 rounded-lg transition ${
                activeView === 'back' ? 'bg-amber-400 text-neutral-950 font-bold' : 'hover:text-white'
              }`}
            >
              Espalda
            </button>
            <button
              onClick={() => setActiveView('both')}
              className={`px-2 py-1 rounded-lg transition ${
                activeView === 'both' ? 'bg-amber-400 text-neutral-950 font-bold' : 'hover:text-white'
              }`}
            >
              Ambos
            </button>
          </div>
        </div>
      )}

      {/* Anatomical Figures Container */}
      <div className="flex items-center justify-center gap-4 sm:gap-6 py-1">
        {/* FRONT / ANTERIOR VIEW */}
        {(activeView === 'front' || activeView === 'both') && (
          <div className="flex flex-col items-center">
            <span className="text-[10px] font-mono text-neutral-500 uppercase tracking-wider mb-1">
              Frente
            </span>
            <svg
              viewBox="0 0 160 300"
              className={`${scaleClass} drop-shadow-md transition-all`}
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Head & Neck Base */}
              <circle cx="80" cy="24" r="14" fill="#333333" />
              <path d="M73 37 H87 V48 H73 Z" fill="#333333" />

              {/* Trapecio (Anterior) */}
              <path
                d="M72 40 L88 40 L96 49 L64 49 Z"
                fill={getMuscleColor('trapecio')}
                fillOpacity={getMuscleOpacity('trapecio')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('trapecio')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('trapecio')}
              />

              {/* Hombros / Deltoides Frontales (Izquierdo y Derecho) */}
              <path
                d="M52 48 C58 48 64 50 64 55 L61 74 C54 70 50 63 50 54 C50 50 51 48 52 48 Z"
                fill={getMuscleColor('hombros')}
                fillOpacity={getMuscleOpacity('hombros')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('hombros')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('hombros')}
              />
              <path
                d="M108 48 C102 48 96 50 96 55 L99 74 C106 70 110 63 110 54 C110 50 109 48 108 48 Z"
                fill={getMuscleColor('hombros')}
                fillOpacity={getMuscleOpacity('hombros')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('hombros')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('hombros')}
              />

              {/* Pecho / Pectorales (Izquierdo y Derecho) */}
              <path
                d="M64 53 C71 52 79 53 79 66 C79 77 71 80 63 80 C57 80 57 66 64 53 Z"
                fill={getMuscleColor('pecho')}
                fillOpacity={getMuscleOpacity('pecho')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('pecho')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('pecho')}
              />
              <path
                d="M96 53 C89 52 81 53 81 66 C81 77 89 80 97 80 C103 80 103 66 96 53 Z"
                fill={getMuscleColor('pecho')}
                fillOpacity={getMuscleOpacity('pecho')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('pecho')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('pecho')}
              />

              {/* Bíceps (Izquierdo y Derecho) */}
              <path
                d="M48 70 C51 70 54 75 54 88 C54 98 48 100 46 99 C44 95 44 80 48 70 Z"
                fill={getMuscleColor('biceps')}
                fillOpacity={getMuscleOpacity('biceps')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('biceps')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('biceps')}
              />
              <path
                d="M112 70 C109 70 106 75 106 88 C106 98 112 100 114 99 C116 95 116 80 112 70 Z"
                fill={getMuscleColor('biceps')}
                fillOpacity={getMuscleOpacity('biceps')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('biceps')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('biceps')}
              />

              {/* Antebrazos (Izquierdo y Derecho) */}
              <path
                d="M44 102 C48 104 50 112 48 126 C46 135 42 136 40 134 C38 126 38 110 44 102 Z"
                fill={getMuscleColor('antebrazos')}
                fillOpacity={getMuscleOpacity('antebrazos')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('antebrazos')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('antebrazos')}
              />
              <path
                d="M116 102 C112 104 110 112 112 126 C114 135 118 136 120 134 C122 126 122 110 116 102 Z"
                fill={getMuscleColor('antebrazos')}
                fillOpacity={getMuscleOpacity('antebrazos')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('antebrazos')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('antebrazos')}
              />

              {/* Core / Abdominales */}
              <path
                d="M68 83 H92 C92 83 94 118 90 128 C86 136 74 136 70 128 C66 118 68 83 68 83 Z"
                fill={getMuscleColor('core')}
                fillOpacity={getMuscleOpacity('core')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('core')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('core')}
              />

              {/* Cuádriceps (Izquierdo y Derecho) */}
              <path
                d="M60 138 C68 136 77 138 77 155 C77 185 74 208 67 212 C61 212 55 190 55 165 C55 148 57 140 60 138 Z"
                fill={getMuscleColor('cuadriceps')}
                fillOpacity={getMuscleOpacity('cuadriceps')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('cuadriceps')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('cuadriceps')}
              />
              <path
                d="M100 138 C92 136 83 138 83 155 C83 185 86 208 93 212 C99 212 105 190 105 165 C105 148 103 140 100 138 Z"
                fill={getMuscleColor('cuadriceps')}
                fillOpacity={getMuscleOpacity('cuadriceps')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('cuadriceps')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('cuadriceps')}
              />

              {/* Gemelos / Pantorrillas (Anterior) */}
              <path
                d="M60 224 C67 222 71 228 71 245 C71 265 67 274 63 275 C58 274 56 255 57 238 C58 228 59 225 60 224 Z"
                fill={getMuscleColor('gemelos')}
                fillOpacity={getMuscleOpacity('gemelos')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('gemelos')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('gemelos')}
              />
              <path
                d="M100 224 C93 222 89 228 89 245 C89 265 93 274 97 275 C102 274 104 255 103 238 C102 228 101 225 100 224 Z"
                fill={getMuscleColor('gemelos')}
                fillOpacity={getMuscleOpacity('gemelos')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('gemelos')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('gemelos')}
              />
            </svg>
          </div>
        )}

        {/* BACK / POSTERIOR VIEW */}
        {(activeView === 'back' || activeView === 'both') && (
          <div className="flex flex-col items-center">
            <span className="text-[10px] font-mono text-neutral-500 uppercase tracking-wider mb-1">
              Espalda
            </span>
            <svg
              viewBox="0 0 160 300"
              className={`${scaleClass} drop-shadow-md transition-all`}
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Head & Neck Base */}
              <circle cx="80" cy="24" r="14" fill="#333333" />
              <path d="M73 37 H87 V46 H73 Z" fill="#333333" />

              {/* Trapecio Superior y Medio (Espalda Alta) */}
              <path
                d="M80 44 L96 49 L88 78 L80 84 L72 78 L64 49 Z"
                fill={getMuscleColor('trapecio')}
                fillOpacity={getMuscleOpacity('trapecio')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('trapecio')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('trapecio')}
              />

              {/* Hombros Posteriores (Deltoides Posterior) */}
              <path
                d="M52 48 C58 48 64 50 64 55 L60 74 C53 70 49 62 49 54 C49 50 51 48 52 48 Z"
                fill={getMuscleColor('hombros')}
                fillOpacity={getMuscleOpacity('hombros')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('hombros')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('hombros')}
              />
              <path
                d="M108 48 C102 48 96 50 96 55 L100 74 C107 70 111 62 111 54 C111 50 109 48 108 48 Z"
                fill={getMuscleColor('hombros')}
                fillOpacity={getMuscleOpacity('hombros')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('hombros')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('hombros')}
              />

              {/* Dorsales / Espalda (Lats) */}
              <path
                d="M62 76 C70 76 74 85 74 116 C68 116 63 110 60 98 C57 88 58 78 62 76 Z"
                fill={getMuscleColor('espalda')}
                fillOpacity={getMuscleOpacity('espalda')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('espalda')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('espalda')}
              />
              <path
                d="M98 76 C90 76 86 85 86 116 C92 116 97 110 100 98 C103 88 102 78 98 76 Z"
                fill={getMuscleColor('espalda')}
                fillOpacity={getMuscleOpacity('espalda')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('espalda')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('espalda')}
              />

              {/* Tríceps (Izquierdo y Derecho) */}
              <path
                d="M47 68 C51 68 53 74 53 88 C53 98 48 100 45 98 C43 93 43 78 47 68 Z"
                fill={getMuscleColor('triceps')}
                fillOpacity={getMuscleOpacity('triceps')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('triceps')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('triceps')}
              />
              <path
                d="M113 68 C109 68 107 74 107 88 C107 98 112 100 115 98 C117 93 117 78 113 68 Z"
                fill={getMuscleColor('triceps')}
                fillOpacity={getMuscleOpacity('triceps')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('triceps')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('triceps')}
              />

              {/* Antebrazos Posteriores */}
              <path
                d="M43 102 C47 104 49 112 47 126 C45 135 41 136 39 134 C37 126 37 110 43 102 Z"
                fill={getMuscleColor('antebrazos')}
                fillOpacity={getMuscleOpacity('antebrazos')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('antebrazos')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('antebrazos')}
              />
              <path
                d="M117 102 C113 104 111 112 113 126 C115 135 119 136 121 134 C123 126 123 110 117 102 Z"
                fill={getMuscleColor('antebrazos')}
                fillOpacity={getMuscleOpacity('antebrazos')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('antebrazos')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('antebrazos')}
              />

              {/* Glúteos (Izquierdo y Derecho) */}
              <path
                d="M60 134 C69 132 79 134 79 148 C79 162 70 166 62 165 C56 163 54 150 56 142 C57 136 58 134 60 134 Z"
                fill={getMuscleColor('gluteos')}
                fillOpacity={getMuscleOpacity('gluteos')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('gluteos')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('gluteos')}
              />
              <path
                d="M100 134 C91 132 81 134 81 148 C81 162 90 166 98 165 C104 163 106 150 104 142 C103 136 102 134 100 134 Z"
                fill={getMuscleColor('gluteos')}
                fillOpacity={getMuscleOpacity('gluteos')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('gluteos')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('gluteos')}
              />

              {/* Isquiosurales / Femorales */}
              <path
                d="M60 170 C68 170 76 172 76 188 C76 205 72 216 66 216 C60 216 56 202 56 186 C56 176 58 171 60 170 Z"
                fill={getMuscleColor('isquios')}
                fillOpacity={getMuscleOpacity('isquios')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('isquios')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('isquios')}
              />
              <path
                d="M100 170 C92 170 84 172 84 188 C84 205 88 216 94 216 C100 216 104 202 104 186 C104 176 102 171 100 170 Z"
                fill={getMuscleColor('isquios')}
                fillOpacity={getMuscleOpacity('isquios')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('isquios')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('isquios')}
              />

              {/* Gemelos / Pantorrillas (Posterior - Gastrocnemio) */}
              <path
                d="M60 224 C68 222 72 228 72 246 C72 265 67 274 63 275 C57 274 55 255 56 238 C57 228 58 225 60 224 Z"
                fill={getMuscleColor('gemelos')}
                fillOpacity={getMuscleOpacity('gemelos')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('gemelos')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('gemelos')}
              />
              <path
                d="M100 224 C92 222 88 228 88 246 C88 265 93 274 97 275 C103 274 105 255 104 238 C103 228 102 225 100 224 Z"
                fill={getMuscleColor('gemelos')}
                fillOpacity={getMuscleOpacity('gemelos')}
                className="transition-colors cursor-pointer hover:brightness-125"
                onMouseEnter={() => setHoveredMuscle('gemelos')}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() => handleMuscleClick('gemelos')}
              />
            </svg>
          </div>
        )}
      </div>

      {/* Tooltip or Hovered Muscle Label */}
      <div className="h-6 mt-1 flex items-center justify-center text-center">
        {hoveredMuscle ? (
          <span className="text-xs font-semibold text-amber-400 animate-in fade-in duration-150">
            {MUSCLE_NAMES[hoveredMuscle]}
            {mode === 'heatmap' && (
              <span className="text-neutral-400 font-normal ml-1">
                ({muscleVolumes[hoveredMuscle] || 0} series)
              </span>
            )}
          </span>
        ) : (
          <span className="text-[11px] text-neutral-500 flex items-center gap-1">
            <Info className="w-3 h-3" />
            Toca o pasa el cursor sobre los músculos
          </span>
        )}
      </div>

      {/* Legend */}
      {showLegend && (
        <div className="w-full pt-3 mt-2 border-t border-neutral-800/80 flex flex-wrap items-center justify-center gap-3 text-[11px]">
          {mode === 'highlight' ? (
            <>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-sm shadow-amber-400/50" />
                <span className="text-neutral-300 font-medium">Principal</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
                <span className="text-neutral-400">Secundario</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-neutral-800" />
                <span className="text-neutral-500">Sin impacto</span>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-neutral-500 text-[10px] uppercase font-mono">Volumen:</span>
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" title="1-3 series" />
                <span className="text-[10px] text-neutral-400">1-3</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-400" title="4-7 series" />
                <span className="text-[10px] text-neutral-400">4-7</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-orange-500" title="8-12 series" />
                <span className="text-[10px] text-neutral-400">8-12</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rose-500" title="13+ series" />
                <span className="text-[10px] text-neutral-400">13+</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
