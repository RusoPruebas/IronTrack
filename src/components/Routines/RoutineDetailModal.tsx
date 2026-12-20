import { typesSummary } from '../../utils/setTypes';
import React, { useState } from 'react';
import { ChevronLeft, Play, Pencil, Copy, Trash2, Trophy, Timer, Sparkles, Share2 } from 'lucide-react';
import { RoutineTemplate } from '../../types/gym';
import { storage } from '../../utils/storage';
import { formatRepRange } from '../../utils/progression';
import { cableFilterFor } from '../../utils/workoutBuilder';
import { isLinkedWithNext, supersetLabels } from '../../utils/supersets';
import { MUSCLE_LABELS } from '../../utils/stats';
import { Sheet } from '../ui/Sheet';

interface RoutineDetailModalProps {
  routine: RoutineTemplate | null;
  isOpen: boolean;
  onClose: () => void;
  onStartRoutine: (routine: RoutineTemplate) => void;
  onEdit?: (routine: RoutineTemplate) => void;
  onDuplicate?: (routine: RoutineTemplate) => void;
  onDelete?: (routine: RoutineTemplate) => void;
  onReview?: (routine: RoutineTemplate) => void;
  onShare?: (routine: RoutineTemplate) => void;
}

/** Minutos aproximados: series × (≈45 s de trabajo + descanso) */
export const estimateMinutes = (r: RoutineTemplate) =>
  Math.max(
    5,
    Math.round(r.exercises.reduce((t, e) => t + (e.targetSets || 3) * (45 + (e.restSeconds ?? 90)), 0) / 60 / 5) * 5
  );

/** Pantalla "Detalle de rutina" */
export const RoutineDetailModal: React.FC<RoutineDetailModalProps> = ({
  routine,
  isOpen,
  onClose,
  onStartRoutine,
  onEdit,
  onDuplicate,
  onDelete,
  onReview,
  onShare,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!isOpen || !routine) return null;

  const allExercises = storage.getExercises();
  const prs = storage.getPersonalRecords();
  const labels = supersetLabels(routine.exercises);
  const totalSets = routine.exercises.reduce((n, e) => n + (e.targetSets || 0), 0);
  const muscles = Array.from(
    new Set(
      routine.exercises
        .map((e) => allExercises.find((x) => x.id === e.exerciseId)?.category)
        .filter(Boolean)
        .map((c) => MUSCLE_LABELS[c!] || c!)
    )
  );

  return (
    <div className="fixed inset-0 z-50 bg-neutral-950 overflow-y-auto animate-screen">
      <div
        className="max-w-lg mx-auto px-4"
        style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top))', paddingBottom: 'calc(7rem + env(safe-area-inset-bottom))' }}
      >
        {/* Barra superior */}
        <div className="flex items-center justify-between h-12">
          <button onClick={onClose} className="h-11 -ml-1 flex items-center gap-0.5 text-neutral-400 text-[15px]">
            <ChevronLeft className="w-5 h-5" />
            Rutinas
          </button>
          <div className="flex items-center gap-1">
            {onShare && (
              <button
                onClick={() => onShare(routine)}
                aria-label="Compartir rutina"
                className="w-10 h-10 rounded-xl text-neutral-300 flex items-center justify-center active:bg-neutral-900"
              >
                <Share2 className="w-[18px] h-[18px]" />
              </button>
            )}
            {onReview && (
              <button
                onClick={() => onReview(routine)}
                aria-label="Compartir para revisar"
                className="w-10 h-10 rounded-xl text-neutral-300 flex items-center justify-center active:bg-neutral-900"
              >
                <Sparkles className="w-[18px] h-[18px]" />
              </button>
            )}
            {onEdit && (
              <button
                onClick={() => onEdit(routine)}
                aria-label="Editar rutina"
                className="w-10 h-10 rounded-xl text-neutral-300 flex items-center justify-center active:bg-neutral-900"
              >
                <Pencil className="w-[18px] h-[18px]" />
              </button>
            )}
            {onDuplicate && (
              <button
                onClick={() => onDuplicate(routine)}
                aria-label="Duplicar rutina"
                className="w-10 h-10 rounded-xl text-neutral-300 flex items-center justify-center active:bg-neutral-900"
              >
                <Copy className="w-[18px] h-[18px]" />
              </button>
            )}
            {onDelete && (
              <button
                onClick={() => setConfirmDelete(true)}
                aria-label="Borrar rutina"
                className="w-10 h-10 rounded-xl text-[#F27A73] flex items-center justify-center active:bg-neutral-900"
              >
                <Trash2 className="w-[18px] h-[18px]" />
              </button>
            )}
          </div>
        </div>

        {/* Cabecera */}
        <div className="pt-2 pb-5 space-y-2">
          <div className="flex items-center gap-2">
            <span className="w-1 h-5 rounded-full" style={{ backgroundColor: routine.color || '#F5A524' }} />
            {routine.folder && <span className="text-[13px] text-neutral-400">{routine.folder}</span>}
          </div>
          <h1 className="screen-title">{routine.title}</h1>
          {routine.description && <p className="text-sm leading-5 text-neutral-400">{routine.description}</p>}
          <div className="grid grid-cols-3 gap-2 pt-2">
            {[
              [String(routine.exercises.length), 'ejercicios'],
              [String(totalSets), 'series'],
              [`≈${estimateMinutes(routine)}`, 'minutos'],
            ].map(([v, l]) => (
              <div key={l} className="bg-neutral-900 rounded-xl px-3 py-2.5">
                <p className="font-mono text-[22px] leading-7 font-bold text-white">{v}</p>
                <p className="text-xs text-neutral-500">{l}</p>
              </div>
            ))}
          </div>
          {muscles.length > 0 && <p className="text-[13px] text-neutral-500 pt-1">{muscles.join(' · ')}</p>}
        </div>

        {/* Ejercicios */}
        <h2 className="section-label mb-2">Ejercicios</h2>
        <div className="bg-neutral-900 rounded-2xl overflow-hidden">
          {routine.exercises.map((reItem, index) => {
            const ex = allExercises.find((e) => e.id === reItem.exerciseId);
            const cableId =
              ex?.equipment === 'polea' ? reItem.cableId ?? storage.getLastCableForExercise(reItem.exerciseId) : undefined;
            const prevSets = ex
              ? storage.getPreviousSetsForExercise(reItem.exerciseId, cableFilterFor(ex, cableId))
              : storage.getPreviousSetsForExercise(reItem.exerciseId);
            const cableName = storage.getCableName(cableId);
            const repsLabel =
              formatRepRange(reItem.repsMin ?? reItem.defaultReps, reItem.repsMax ?? reItem.defaultReps) || '10';
            const pr = cableId ? storage.getRecordFor(reItem.exerciseId, cableId) : prs[reItem.exerciseId];
            const ss = reItem.supersetId ? labels[reItem.supersetId] : undefined;
            const linkedPrev = index > 0 && isLinkedWithNext(routine.exercises, index - 1);
            const linkedNext = isLinkedWithNext(routine.exercises, index);

            return (
              <div
                key={index}
                className={`relative flex gap-3 px-4 py-3.5 ${index > 0 && !linkedPrev ? 'border-t border-neutral-800' : ''}`}
              >
                {ss && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 w-[3px] bg-amber-400 ${linkedPrev ? 'top-0' : 'top-3'} ${linkedNext ? 'bottom-0' : 'bottom-3'}`}
                  />
                )}
                <span className="w-7 h-7 shrink-0 rounded-lg bg-neutral-800 text-neutral-400 font-mono text-sm font-semibold flex items-center justify-center">
                  {ss ? `${ss}${routine.exercises.slice(0, index + 1).filter((x) => x.supersetId === reItem.supersetId).length}` : index + 1}
                </span>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[15px] font-semibold text-white leading-5">{ex ? ex.name : 'Ejercicio'}</p>
                    {pr && (
                      <span className="shrink-0 flex items-center gap-1 text-xs font-semibold text-amber-400">
                        <Trophy className="w-3 h-3" />
                        <span className="font-mono">{pr.maxWeight}</span> kg
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] text-neutral-400 flex flex-wrap items-center gap-x-1.5">
                    <span className="font-mono text-neutral-200">
                      {reItem.setTypes?.some((t) => t !== 'normal') ? `${typesSummary(reItem.setTypes, reItem.targetSets)} · ${repsLabel}` : `${reItem.targetSets} × ${repsLabel}`}
                    </span>
                    {reItem.restSeconds ? (
                      <span className="flex items-center gap-0.5">
                        · <Timer className="w-3 h-3" />
                        {reItem.restSeconds >= 60 && reItem.restSeconds % 60 === 0
                          ? `${reItem.restSeconds / 60} min`
                          : `${reItem.restSeconds} s`}
                      </span>
                    ) : null}
                    {ss && <span className="text-amber-400">· Superserie {ss}</span>}
                  </p>
                  {cableName && (
                    <span className="inline-flex h-6 px-2 items-center rounded-md bg-[#0F2233] text-[#8FB4FF] text-xs font-medium">
                      Polea · {cableName}
                    </span>
                  )}
                  {prevSets.length > 0 ? (
                    <p className="text-xs text-neutral-500">
                      Última vez:{' '}
                      <span className="font-mono text-neutral-300">
                        {prevSets
                          .slice(0, 5)
                          .map((s) => `${s.weight}×${s.reps}`)
                          .join('  ')}
                      </span>
                    </p>
                  ) : (
                    <p className="text-xs text-neutral-600">Sin registros todavía</p>
                  )}
                  {reItem.notes && <p className="text-xs italic text-neutral-400">{reItem.notes}</p>}
                </div>
              </div>
            );
          })}
          {routine.exercises.length === 0 && (
            <p className="px-4 py-6 text-center text-sm text-neutral-500">Esta rutina no tiene ejercicios todavía.</p>
          )}
        </div>
      </div>

      {/* Botón fijo abajo */}
      <div
        className="fixed bottom-0 left-0 right-0 bg-neutral-950/95 backdrop-blur border-t border-neutral-900 px-4 pt-3"
        style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
      >
        <button
          onClick={() => {
            onClose();
            onStartRoutine(routine);
          }}
          disabled={routine.exercises.length === 0}
          className="max-w-lg mx-auto w-full h-[54px] rounded-[14px] bg-amber-400 text-neutral-950 text-base font-bold flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-40"
        >
          <Play className="w-4 h-4 fill-current" />
          Empezar esta rutina
        </button>
      </div>

      <Sheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="¿Borrar esta rutina?"
        subtitle="Tu historial de entrenos no se borra, solo la plantilla."
      >
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setConfirmDelete(false)} className="h-12 rounded-xl bg-neutral-800 text-white text-sm font-semibold">
            Cancelar
          </button>
          <button
            onClick={() => {
              setConfirmDelete(false);
              onDelete?.(routine);
            }}
            className="h-12 rounded-xl bg-[#E5484D] text-white text-sm font-bold"
          >
            Borrar
          </button>
        </div>
      </Sheet>
    </div>
  );
};
