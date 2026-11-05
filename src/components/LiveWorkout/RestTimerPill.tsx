import React, { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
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
  const pos = { bottom: 'calc(1rem + env(safe-area-inset-bottom))' };

  if (secondsLeft <= 0) {
    return (
      <div className="fixed left-3 right-3 z-50 max-w-lg mx-auto animate-sheet" style={pos}>
        <button
          onClick={onCancel}
          className="w-full h-14 flex items-center justify-center gap-2 bg-[#3FB68B] text-neutral-950 font-bold rounded-2xl shadow-2xl text-[15px]"
        >
          <Bell className="w-5 h-5" />
          ¡A por la siguiente serie!
        </button>
      </div>
    );
  }

  const btn = 'h-10 px-3 rounded-xl bg-neutral-700 text-white text-sm font-semibold font-mono active:bg-neutral-600';
  return (
    <div
      role="timer"
      aria-label="Descanso"
      className="fixed left-3 right-3 z-50 max-w-lg mx-auto animate-sheet bg-neutral-800 border border-neutral-700 rounded-2xl shadow-2xl overflow-hidden"
      style={pos}
    >
      <span aria-hidden="true" className="absolute left-0 top-0 h-[3px] bg-amber-400 transition-[width] duration-300" style={{ width: `${percentage}%` }} />
      <div className="flex items-center gap-2 px-3 h-16">
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">Descanso</p>
          <p className="font-mono text-[28px] leading-8 font-bold text-white">{formatTime(secondsLeft)}</p>
        </div>
        <button onClick={() => onAdjust(-15)} className={btn} aria-label="Quitar 15 segundos">
          −15
        </button>
        <button onClick={() => onAdjust(15)} className={btn} aria-label="Añadir 15 segundos">
          +15
        </button>
        <button onClick={onCancel} className="h-10 px-3.5 rounded-xl bg-amber-400 text-neutral-950 text-sm font-bold">
          Saltar
        </button>
      </div>
    </div>
  );
};
