import React, { useState } from 'react';
import {
  Smartphone,
  Flame,
  Play,
  RotateCcw,
  Check,
  Copy,
  Code,
  Sparkles,
  Trophy,
  X,
  Dumbbell,
  CheckCircle2,
} from 'lucide-react';
import { widgetBridge } from '../../utils/widgetBridge';
import { RoutineTemplate } from '../../types/gym';
import { storage } from '../../utils/storage';

interface WidgetHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStartRoutine?: (routine: RoutineTemplate) => void;
}

export const WidgetHubModal: React.FC<WidgetHubModalProps> = ({
  isOpen,
  onClose,
  onStartRoutine,
}) => {
  const [data, setData] = useState(() => widgetBridge.getWidgetData());
  const [activeTab, setActiveTab] = useState<'preview' | 'code'>('preview');

  if (!isOpen) return null;

  const handleSync = () => {
    const updated = widgetBridge.syncWidgetData();
    if (updated) setData(updated);
  };


  const routines = storage.getRoutines();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-neutral-900 border border-neutral-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/10 border border-amber-400/30 text-amber-400 flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Widgets de Pantalla de Inicio
              </h2>
              <p className="text-xs text-neutral-400">
                Lleva tus rutinas y racha al escritorio de tu móvil
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white flex items-center justify-center transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex items-center gap-1 p-1 bg-neutral-950 border border-neutral-800 rounded-2xl">
          <button
            onClick={() => setActiveTab('preview')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition flex items-center justify-center gap-2 ${
              activeTab === 'preview'
                ? 'bg-amber-400 text-neutral-950 shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            <span>Vista previa</span>
          </button>
          <button
            onClick={() => setActiveTab('code')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition flex items-center justify-center gap-2 ${
              activeTab === 'code'
                ? 'bg-amber-400 text-neutral-950 shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Code className="w-4 h-4" />
            <span>Cómo añadirlo</span>
          </button>
        </div>

        {/* Sync bar */}
        <div className="flex items-center justify-between px-3.5 py-2 bg-neutral-950/80 border border-neutral-800 rounded-2xl text-xs">
          <span className="text-neutral-400">
            Última sincronización: <strong className="text-white font-mono">{data.lastUpdated}</strong>
          </span>
          <button
            onClick={handleSync}
            className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 hover:text-white rounded-lg transition flex items-center gap-1.5 text-[11px] font-semibold"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Sincronizar Datos</span>
          </button>
        </div>

        {activeTab === 'preview' ? (
          <div className="space-y-6">
            {/* Widget 1: 4x2 Misión de Hoy */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-neutral-400 uppercase tracking-wider">
                <span>Widget 4×2: Misión de Hoy (Rutina & Pesos)</span>
                <span className="text-amber-400 font-mono text-[10px]">Recomendado</span>
              </div>

              {/* The Phone Widget Container */}
              <div className="p-4 sm:p-5 bg-gradient-to-br from-neutral-900 via-neutral-950 to-black border-2 border-neutral-800 rounded-3xl shadow-xl relative overflow-hidden space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                      <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400 font-bold">
                        IronTrack Widget
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-white">
                      {data.todayRoutine?.title || 'Rutina de Hoy'}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5 bg-neutral-900/90 border border-neutral-800 px-2.5 py-1 rounded-xl">
                    <Flame className="w-3.5 h-3.5 text-amber-400 fill-current" />
                    <span className="text-xs font-mono font-bold text-white">
                      {data.streakDays} {data.streakDays === 1 ? 'día' : 'días'}
                    </span>
                  </div>
                </div>

                {/* Exercises list with previous weights */}
                <div className="space-y-1.5 py-1">
                  {data.todayRoutine?.exercises.slice(0, 3).map((ex, i) => (
                    <div
                      key={i}
                      className="p-2 bg-neutral-900/80 rounded-xl border border-neutral-800/80 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="text-neutral-500 font-mono text-[10px]">{i + 1}.</span>
                        <span className="text-neutral-200 font-medium truncate">{ex.name}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                        {ex.previousWeight ? (
                          <span className="text-amber-400 font-bold bg-amber-400/10 px-2 py-0.5 rounded border border-amber-400/20">
                            {ex.previousWeight} kg × {ex.previousReps || 10}
                          </span>
                        ) : (
                          <span className="text-neutral-500">{ex.targetSets} sets</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Widget Footer Action */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-neutral-400">
                    {data.hasTrainedToday ? '✅ Ya entrenaste hoy' : '⚡ Toca para abrir rutina'}
                  </span>
                  {data.todayRoutine && onStartRoutine && (
                    <button
                      onClick={() => {
                        const r = routines.find((item) => item.id === data.todayRoutine?.id) || routines[0];
                        if (r) {
                          onClose();
                          onStartRoutine(r);
                        }
                      }}
                      className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded-xl shadow transition flex items-center gap-1"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Iniciar Ahora</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Widget 2: 2x2 Racha & Tonelaje Semanal */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-bold text-neutral-400 uppercase tracking-wider">
                  Widget 2×2: Racha y Tonelaje
                </div>
                <div className="p-4 bg-gradient-to-br from-neutral-900 via-neutral-950 to-black border-2 border-neutral-800 rounded-3xl shadow-xl flex flex-col justify-between space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Flame className="w-5 h-5 text-amber-400 fill-current" />
                      <span className="text-xs font-bold text-white">Racha</span>
                    </div>
                    <span className="text-lg font-black font-mono text-amber-400">
                      {data.streakDays} {data.streakDays === 1 ? 'DÍA' : 'DÍAS'}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] text-neutral-400">Volumen esta semana:</div>
                    <div className="text-xl font-black font-mono text-white">
                      {(data.weeklyVolumeKg / 1000).toFixed(1)}k <span className="text-xs font-normal text-neutral-400">kg</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-neutral-800 flex items-center justify-between text-[11px] text-neutral-400">
                    <span>Sesiones:</span>
                    <span className="font-bold text-white font-mono">{data.weeklyWorkouts} entrenos</span>
                  </div>
                </div>
              </div>

              {/* Widget 3: 4x1 Barra Rápida */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-neutral-400 uppercase tracking-wider">
                  Widget 4×1: Acceso Directo
                </div>
                <div className="p-4 bg-gradient-to-br from-neutral-900 via-neutral-950 to-black border-2 border-neutral-800 rounded-3xl shadow-xl flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-amber-400 text-neutral-950 flex items-center justify-center font-bold">
                      <Dumbbell className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white">IronTrack</div>
                      <div className="text-[10px] text-neutral-400">1-Tap para entrenar</div>
                    </div>
                  </div>

                  <button
                    onClick={onClose}
                    className="px-3 py-1.5 bg-amber-400 text-neutral-950 text-xs font-bold rounded-xl shadow"
                  >
                    Abrir App
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Cómo añadir el widget */
          <div className="space-y-3">
            <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-2 text-xs leading-relaxed text-neutral-300">
              <h4 className="font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                Añadir el widget a tu pantalla de inicio (Android)
              </h4>
              <ol className="list-decimal pl-5 space-y-1.5 text-neutral-300">
                <li>Mantén pulsado un hueco vacío de la pantalla de inicio.</li>
                <li>Toca <strong>Widgets</strong> y busca <strong>IronTrack</strong>.</li>
                <li>Arrástralo a la pantalla. Puedes hacerlo más grande o más pequeño.</li>
              </ol>
              <p className="text-neutral-400">Hay 4 widgets para elegir:</p>
              <ul className="space-y-1 text-neutral-300">
                <li>
                  <strong>Hoy toca</strong> (grande): la rutina de hoy con tus últimos pesos y un botón ▶ Empezar.
                </li>
                <li>
                  <strong>Racha</strong> (cuadrado): semanas seguidas entrenando y los días que has ido esta semana.
                </li>
                <li>
                  <strong>Empezar</strong> (pequeño): un botón que abre la app directamente entrenando.
                </li>
                <li>
                  <strong>Último entreno</strong> (alargado): tu última sesión y tu último récord.
                </li>
              </ul>
              <p className="text-neutral-400">Se actualizan solos al entrenar, al salir de la app y cada media hora.</p>
            </div>
            <p className="text-[11px] text-neutral-500 px-1">
              En iPhone (versión web) no hay widgets: Apple no lo permite a las apps web.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
