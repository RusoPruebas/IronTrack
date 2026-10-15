import React, { useEffect, useRef, useState } from 'react';
import { Timer, Plus, Minus, X, Bell } from 'lucide-react';
import { sound } from '../../utils/sound';

interface RestTimerPillProps {
  /** Momento (ms) en que termina el descanso */
  endsAt: number;
  /** Duración total, solo para la barra de progreso */
  totalSeconds: number;
  /** Sumar/restar segundos al descanso actual */
  onAdjust: (deltaSeconds: number) => void;
  onFinish?: () => void;
  onCancel: () => void;
}

const formatTime = (secs: number) => {
  const mins = Math.floor(secs / 60);
  const remainder = secs % 60;
  return `${mins}:${remainder.toString().padStart(2, '0')}`;
};

/**
 * Temporizador basado en la hora de fin (no en contar segundos):
 * no se congela al pulsar +/- ni al bloquear el móvil o cambiar de app.
 */
export const RestTimerPill: React.FC<RestTimerPillProps> = ({
  endsAt,
  totalSeconds,
  onAdjust,
  onFinish,
  onCancel,
}) => {
  const computeLeft = () => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
  const [secondsLeft, setSecondsLeft] = useState(computeLeft);
  const [isExpanded, setIsExpanded] = useState(false);
  const finishedRef = useRef(false);
  const lastTickRef = useRef<number | null>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  // Si cambia la hora de fin (nuevo descanso o +/-), se reinicia el estado
  useEffect(() => {
    finishedRef.current = false;
    lastTickRef.current = null;
    setSecondsLeft(computeLeft());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt]);

  // Un único intervalo que recalcula desde la hora de fin
  useEffect(() => {
    const tick = () => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setSecondsLeft(left);

      if (left > 0 && left <= 3 && lastTickRef.current !== left) {
        lastTickRef.current = left;
        sound.playTick();
      }

      if (left <= 0 && !finishedRef.current) {
        finishedRef.current = true;
        sound.playTimerDone();
        try {
          navigator.vibrate?.([200, 100, 200]);
        } catch {
          /* ignorar */
        }
      }
    };
    tick();
    const interval = setInterval(tick, 250);
    // Al volver a la app, actualizar al momento
    const onVisible = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [endsAt]);

  // Cuando termina, el aviso verde se queda unos segundos y luego se cierra solo
  useEffect(() => {
    if (secondsLeft > 0) return;
    const t = setTimeout(() => onFinishRef.current?.(), 6000);
    return () => clearTimeout(t);
  }, [secondsLeft]);

  const percentage = Math.max(0, Math.min(100, (secondsLeft / Math.max(1, totalSeconds)) * 100));

  if (secondsLeft <= 0) {
    return (
      <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 w-max max-w-[92vw]">
        <button
          onClick={onCancel}
          className="flex items-center gap-2 px-4 py-2.5 bg-emerald-500 text-neutral-950 font-bold rounded-2xl shadow-xl shadow-emerald-500/20 text-sm animate-bounce"
        >
          <Bell className="w-4 h-4" />
          <span>¡Descanso terminado!</span>
          <X className="w-4 h-4 ml-1" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-24 right-3 z-50 max-w-[92vw] animate-in fade-in slide-in-from-bottom-4 duration-200">
      {isExpanded ? (
        <div className="bg-neutral-900/95 border border-amber-500/40 rounded-3xl p-4 shadow-2xl backdrop-blur-md flex flex-col gap-3 w-[260px] max-w-[92vw]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-semibold text-neutral-300">Descanso entre series</span>
            </div>
            <button
              onClick={() => setIsExpanded(false)}
              className="text-neutral-400 hover:text-white p-1"
              aria-label="Minimizar temporizador"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="text-center py-1">
            <span className="font-mono text-4xl font-extrabold tracking-tight text-amber-400 tabular-nums">
              {formatTime(secondsLeft)}
            </span>
          </div>

          {/* Ajustes rápidos */}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => onAdjust(-15)}
              className="flex items-center justify-center gap-1 py-2.5 px-2 bg-neutral-800 hover:bg-neutral-700 active:scale-95 text-sm font-mono text-neutral-200 rounded-xl transition"
            >
              <Minus className="w-3.5 h-3.5" /> 15s
            </button>
            <button
              onClick={() => onAdjust(30)}
              className="flex items-center justify-center gap-1 py-2.5 px-2 bg-neutral-800 hover:bg-neutral-700 active:scale-95 text-sm font-mono text-neutral-200 rounded-xl transition"
            >
              <Plus className="w-3.5 h-3.5" /> 30s
            </button>
          </div>

          <button
            onClick={onCancel}
            className="w-full py-2 text-xs text-neutral-400 hover:text-rose-400 transition text-center"
          >
            Saltar descanso
          </button>
        </div>
      ) : (
        <div
          onClick={() => setIsExpanded(true)}
          className="flex items-center gap-2.5 px-4 py-2.5 bg-neutral-900/90 hover:bg-neutral-850 border border-amber-500/50 rounded-2xl shadow-xl backdrop-blur-md cursor-pointer group active:scale-95 transition"
        >
          <div className="relative w-5 h-5 flex items-center justify-center">
            <Timer className="w-4 h-4 text-amber-400" />
            <svg className="absolute inset-0 w-full h-full -rotate-90">
              <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="2" fill="none" className="text-neutral-800" />
              <circle
                cx="10"
                cy="10"
                r="8"
                stroke="currentColor"
                strokeWidth="2"
                fill="none"
                strokeDasharray={50.2}
                strokeDashoffset={50.2 - (50.2 * percentage) / 100}
                className="text-amber-400 transition-all duration-500"
              />
            </svg>
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] text-neutral-400 uppercase tracking-wider font-semibold">Descanso</span>
            <span className="font-mono text-sm font-bold text-white tabular-nums">{formatTime(secondsLeft)}</span>
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onCancel();
            }}
            className="ml-1 p-1 text-neutral-500 hover:text-neutral-200 rounded-lg"
            aria-label="Saltar descanso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
