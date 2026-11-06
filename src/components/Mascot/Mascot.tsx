import React, { useMemo, useState } from 'react';
import { CompletedWorkout } from '../../types/gym';
import { getMascot } from '../../utils/mascot';
import { MascotMood, mascotSvg, MASCOT_STAGES } from './mascotSvg';
import { Sheet } from '../ui/Sheet';

/** Solo el dibujo */
export const MascotArt: React.FC<{ stage: number; mood?: MascotMood; size?: number; label?: string; className?: string }> = ({
  stage,
  mood = 'happy',
  size = 64,
  label,
  className,
}) => {
  const html = useMemo(() => mascotSvg(stage, mood, size, label), [stage, mood, size, label]);
  return <span className={`inline-block shrink-0 ${className || ''}`} style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: html }} />;
};

/** Tarjeta de tu mancuerna (pantalla Rutinas). Al tocarla se ven todas las fases. */
export const MascotCard: React.FC<{ history: CompletedWorkout[] }> = ({ history }) => {
  const m = useMemo(() => getMascot(history), [history]);
  const [open, setOpen] = useState(false);
  const pct = m.next ? Math.min(100, ((m.streak - MASCOT_STAGES[m.stage].weeks) / (MASCOT_STAGES[m.stage + 1].weeks - MASCOT_STAGES[m.stage].weeks)) * 100) : 100;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="w-full flex items-center gap-3 pl-2 pr-4 py-2 bg-neutral-900 rounded-2xl text-left active:bg-neutral-800/70"
        aria-label={`Tu mancuerna: ${m.name}, ${m.streak} semanas seguidas`}
      >
        <MascotArt stage={m.stage} mood={m.mood} size={72} />
        <span className="flex-1 min-w-0 space-y-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-[15px] font-semibold text-white truncate">{m.name}</span>
            <span className="text-xs text-neutral-400 shrink-0">
              <span className="font-mono text-[15px] font-semibold text-amber-400">{m.streak}</span> {m.streak === 1 ? 'semana' : 'semanas'}
            </span>
          </span>
          <span className={`block text-xs ${m.mood === 'worried' ? 'text-[#F27A73]' : 'text-neutral-400'}`}>{m.message}</span>
          {m.next && (
            <span className="flex items-center gap-2">
              <span className="flex-1 h-1.5 rounded-full bg-neutral-800 overflow-hidden">
                <span className="block h-full bg-amber-400 rounded-full" style={{ width: `${Math.max(4, pct)}%` }} />
              </span>
              <span className="text-[11px] text-neutral-500 shrink-0">
                {m.next.weeksLeft} sem para {m.next.name}
              </span>
            </span>
          )}
        </span>
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title="Tu mancuerna" subtitle="Crece con las semanas seguidas que entrenas">
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {MASCOT_STAGES.map((s, i) => {
              const unlocked = i <= m.stage;
              return (
                <div
                  key={s.name}
                  className={`rounded-xl p-2 flex flex-col items-center gap-1 ${i === m.stage ? 'bg-amber-950 ring-1 ring-amber-800' : 'bg-neutral-800/60'}`}
                >
                  <span style={{ opacity: unlocked ? 1 : 0.25, filter: unlocked ? undefined : 'grayscale(1)' }}>
                    <MascotArt stage={i} size={76} />
                  </span>
                  <span className={`text-xs font-semibold ${unlocked ? 'text-white' : 'text-neutral-500'}`}>{s.name}</span>
                  <span className="text-[11px] text-neutral-500">{s.weeks === 0 ? 'Inicio' : `${s.weeks} sem`}</span>
                </div>
              );
            })}
          </div>
          <ul className="text-[13px] leading-5 text-neutral-400 space-y-1.5 list-disc pl-5">
            <li>Cuenta una semana si entrenas al menos un día de lunes a domingo.</li>
            <li>Si a partir del jueves no has entrenado, se preocupa.</li>
            <li>Si pierdes la racha se duerme y baja como mucho dos fases, no vuelve al principio.</li>
          </ul>
        </div>
      </Sheet>
    </>
  );
};
