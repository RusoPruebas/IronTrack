import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { RoutineTemplate } from '../../types/gym';
import { storage } from '../../utils/storage';
import { importShare, openShare, OpenedShare } from '../../utils/routineShare';
import { typesSummary } from '../../utils/setTypes';
import { haptics } from '../../utils/haptics';

/** Abrir una rutina compartida (por código, enlace o QR) */
export const ReceiveRoutineModal: React.FC<{
  code: string;
  onClose: () => void;
  onSaved: (r: RoutineTemplate) => void;
  onStart: (r: RoutineTemplate, saved: boolean) => void;
}> = ({ code, onClose, onSaved, onStart }) => {
  const [data, setData] = useState<OpenedShare | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'missing' | 'error'>('loading');
  const all = useMemo(() => storage.getExercises(), []);

  useEffect(() => {
    let alive = true;
    openShare(code)
      .then((d) => {
        if (!alive) return;
        setData(d);
        setState(d ? 'ok' : 'missing');
      })
      .catch(() => alive && setState('error'));
    return () => {
      alive = false;
    };
  }, [code]);

  const nameOf = (id: string) => all.find((e) => e.id === id)?.name || data?.routine.custom?.find((c) => c.id === id)?.name || 'Ejercicio';
  const initials = (data?.author || '?')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const save = () => {
    if (!data) return;
    const r = importShare(data);
    haptics.success();
    onSaved(r);
  };

  const startNow = () => {
    if (!data) return;
    // Para empezar sin guardar, se monta una rutina temporal (no aparece en tus rutinas)
    const temp: RoutineTemplate = {
      id: `shared_${data.code}`,
      title: data.routine.title,
      color: data.routine.color,
      exercises: data.routine.exercises.filter((e) => all.some((x) => x.id === e.exerciseId)),
    };
    onStart(temp, false);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-neutral-950 overflow-y-auto animate-screen" role="dialog" aria-label="Rutina compartida">
      <div
        className="max-w-lg mx-auto px-4 space-y-4"
        style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top))', paddingBottom: 'calc(9rem + env(safe-area-inset-bottom))' }}
      >
        <div className="flex items-center justify-between h-12">
          <span className="text-[13px] font-bold tracking-[0.08em] uppercase text-neutral-500">Rutina compartida · {code}</span>
          <button onClick={onClose} aria-label="Cerrar" className="w-11 h-11 -mr-2.5 flex items-center justify-center text-white">
            <X className="w-[22px] h-[22px]" />
          </button>
        </div>

        {state === 'loading' && <p className="py-16 text-center text-neutral-400">Abriendo rutina…</p>}
        {state === 'missing' && (
          <p className="py-16 text-center text-neutral-300">
            No existe ninguna rutina con el código <b className="font-mono">{code}</b>. Revisa que esté bien escrito.
          </p>
        )}
        {state === 'error' && <p className="py-16 text-center text-neutral-300">No hay conexión con el servidor. Inténtalo de nuevo en un momento.</p>}

        {state === 'ok' && data && (
          <>
            {data.author && (
              <div className="flex items-center gap-2.5 px-3 py-2.5 bg-neutral-900 rounded-[14px]">
                <span className="w-9 h-9 rounded-full bg-amber-950 text-amber-400 text-sm font-extrabold flex items-center justify-center">{initials}</span>
                <span className="text-sm text-neutral-300">
                  <b className="text-white">{data.author}</b> te ha pasado esta rutina
                </span>
              </div>
            )}
            <div className="flex gap-3 px-1">
              <span className="w-1 rounded-full" style={{ backgroundColor: data.routine.color || '#F5A524' }} />
              <span>
                <span className="block text-[28px] leading-[34px] font-extrabold tracking-tight text-white">{data.routine.title}</span>
                <span className="block text-[13px] text-neutral-400">{data.routine.exercises.length} ejercicios</span>
              </span>
            </div>
            <ol className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
              {data.routine.exercises.map((e, i) => {
                const reps = e.repsMin && e.repsMax && e.repsMin !== e.repsMax ? `${e.repsMin}-${e.repsMax}` : `${e.repsMax ?? e.defaultReps}`;
                const sets = e.setTypes?.some((t) => t !== 'normal') ? typesSummary(e.setTypes, e.targetSets) : `${e.targetSets}`;
                return (
                  <li key={i} className="grid grid-cols-[26px_1fr] gap-2.5 px-4 py-3">
                    <span className="font-mono text-[17px] font-bold text-neutral-600">{i + 1}</span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold text-white">{nameOf(e.exerciseId)}</span>
                      <span className="block text-xs text-neutral-400">
                        {sets} · {reps} reps{e.defaultWeight ? ` · ${String(e.defaultWeight).replace('.', ',')} kg` : ''}
                      </span>
                      {e.notes && <span className="block text-xs italic text-neutral-500">{e.notes}</span>}
                    </span>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </div>

      {state === 'ok' && data && (
        <div className="fixed left-0 right-0 bottom-0 bg-neutral-950/95 px-4 pt-3" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
          <div className="max-w-lg mx-auto space-y-2.5">
            <p className="text-center text-xs text-neutral-500">Los pesos serán los tuyos: si ya has hecho estos ejercicios, saldrán los de tu última vez.</p>
            <button onClick={save} className="w-full h-[52px] rounded-[14px] bg-amber-400 text-neutral-950 text-base font-bold">
              Guardar en mis rutinas
            </button>
            <button onClick={startNow} className="w-full h-[46px] rounded-[14px] bg-neutral-800 text-white text-[15px] font-semibold">
              Empezar sin guardar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
