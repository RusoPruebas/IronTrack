import React, { useCallback, useState } from 'react';
import { Plus, Trash2, Dumbbell, GripVertical } from 'lucide-react';
import { moveItem, useDragReorder } from '../../utils/useDragReorder';
import { RoutineTemplate, Exercise, SetType } from '../../types/gym';
import { storage } from '../../utils/storage';
import { ExercisePickerModal } from '../LiveWorkout/ExercisePickerModal';
import { NumericInput } from '../common/NumericInput';
import { RepRangeInput } from '../common/RepRangeInput';
import { CablePicker } from '../common/CablePicker';
import { fitTypes, SET_TYPE_INFO, SET_TYPE_ORDER, storedTypes } from '../../utils/setTypes';
import { cleanSupersets, isLinkedWithNext, supersetLabels, toggleLinkWithNext } from '../../utils/supersets';
import { Link2, Link2Off } from 'lucide-react';

interface RoutineEditorModalProps {
  routine?: RoutineTemplate | null;
  isOpen: boolean;
  onClose: () => void;
  onSaved: (routine: RoutineTemplate) => void;
}

export const RoutineEditorModal: React.FC<RoutineEditorModalProps> = ({
  routine,
  isOpen,
  onClose,
  onSaved,
}) => {
  const [title, setTitle] = useState(routine?.title || '');
  const [description, setDescription] = useState(routine?.description || '');
  const [folder, setFolder] = useState(routine?.folder || 'Mis Rutinas');
  const [color, setColor] = useState(routine?.color || '#f59e0b');

  const allExercises = storage.getExercises();

  const [routineExercises, setRoutineExercises] = useState<
    {
      exerciseId: string;
      targetSets: number;
      defaultReps?: number;
      defaultWeight?: number;
      restSeconds?: number;
      notes?: string;
      repsMin?: number;
      repsMax?: number;
      cableId?: string;
      supersetId?: string;
      setTypes?: SetType[];
    }[]
  >(() =>
    (routine?.exercises || []).map((e) => ({
      ...e,
      // Rutinas antiguas: solo tenían un número de reps
      repsMin: e.repsMin ?? e.defaultReps ?? 10,
      repsMax: e.repsMax ?? e.defaultReps ?? 10,
    }))
  );

  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const numberFieldClass =
    'w-full h-10 bg-neutral-800 border border-transparent focus:border-amber-400 rounded-[10px] px-1 text-center font-mono text-[17px] font-semibold text-white outline-none';

  const reorder = useCallback((from: number, to: number) => setRoutineExercises((prev) => cleanSupersets(moveItem(prev, from, to))), []);
  const drag = useDragReorder(routineExercises.length, reorder, { delay: 120 });

  if (!isOpen) return null;

  const handleAddExercise = (exercise: Exercise) => {
    setRoutineExercises((prev) => [
      ...prev,
      {
        exerciseId: exercise.id,
        targetSets: 3,
        defaultReps: 12,
        repsMin: 8,
        repsMax: 12,
        defaultWeight: 0,
        restSeconds: 90,
        cableId: exercise.equipment === 'polea' ? storage.getLastCableForExercise(exercise.id) : undefined,
      },
    ]);
  };

  const handleRemoveExercise = (index: number) => {
    setRoutineExercises((prev) => cleanSupersets(prev.filter((_, i) => i !== index)));
  };

  const handlePatchEx = (index: number, patch: Record<string, unknown>) => {
    setRoutineExercises((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const handleUpdateEx = (index: number, field: string, value: number | string) => {
    setRoutineExercises((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const next = { ...item, [field]: value };
        // Al cambiar el número de series, los tipos se ajustan (las nuevas, normales)
        if (field === 'targetSets' && item.setTypes) next.setTypes = fitTypes(item.setTypes, Number(value));
        return next;
      })
    );
  };

  /** Toca una serie: normal → calentamiento → drop set → al fallo → normal */
  const cycleSetType = (index: number, setIdx: number) => {
    setRoutineExercises((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const types = fitTypes(item.setTypes, item.targetSets);
        const cur = SET_TYPE_ORDER.indexOf(types[setIdx]);
        types[setIdx] = SET_TYPE_ORDER[(cur + 1) % SET_TYPE_ORDER.length];
        return { ...item, setTypes: types };
      })
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const saved: RoutineTemplate = {
      id: routine?.id || `routine_${Date.now()}`,
      title: title.trim(),
      description: description.trim() || undefined,
      folder: folder.trim() || 'Mis Rutinas',
      color,
      exercises: cleanSupersets(routineExercises).map((ex) => ({
        ...ex,
        notes: ex.notes?.trim() ? ex.notes.trim() : undefined,
        setTypes: storedTypes(ex.setTypes, ex.targetSets),
      })),
      isPreset: routine?.isPreset,
    };

    storage.saveRoutine(saved);
    onSaved(saved);
    onClose();
  };

  const COLORS = ['#F5A524', '#5B8CFF', '#3FB68B', '#9B7BF0', '#EC6BA8', '#F25C54', '#2BB3B1'];
  const labels = supersetLabels(routineExercises);
  const fieldCls =
    'w-full h-12 bg-neutral-900 border border-neutral-800 focus:border-amber-400 rounded-xl px-3.5 text-[15px] text-white placeholder-neutral-500 outline-none';

  return (
    <div className="fixed inset-0 z-[55] bg-neutral-950 flex flex-col animate-screen">
      <form onSubmit={handleSave} className="flex flex-col h-full">
        <header
          className="shrink-0 border-b border-neutral-900"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="max-w-2xl mx-auto h-14 px-3 grid grid-cols-[auto_1fr_auto] items-center gap-2">
            <button type="button" onClick={onClose} className="h-10 px-2 text-[15px] text-neutral-400">
              Cancelar
            </button>
            <h2 className="text-center text-[15px] font-semibold text-white truncate">{routine ? 'Editar rutina' : 'Nueva rutina'}</h2>
            <button
              type="submit"
              disabled={routineExercises.length === 0 || !title.trim()}
              className="h-9 px-3.5 rounded-[10px] bg-amber-400 text-neutral-950 text-sm font-bold disabled:bg-neutral-800 disabled:text-neutral-500"
            >
              Guardar
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto">
          <div
            className="max-w-2xl mx-auto px-4 pt-4 space-y-5"
            style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
          >
            <input
              type="text"
              required
              placeholder="Nombre de la rutina"
              aria-label="Nombre de la rutina"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-transparent text-[26px] font-bold tracking-tight text-white placeholder-neutral-600 outline-none"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-neutral-400">Carpeta</span>
                <input
                  type="text"
                  placeholder="Ej. Push Pull Legs"
                  value={folder}
                  onChange={(e) => setFolder(e.target.value)}
                  className={fieldCls}
                />
              </label>
              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-neutral-400">Color</span>
                <div className="h-12 flex items-center gap-1.5 flex-wrap">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      aria-label={`Color ${c}`}
                      aria-pressed={color.toLowerCase() === c.toLowerCase()}
                      style={{ backgroundColor: c }}
                      className={`w-6 h-6 rounded-full ${color.toLowerCase() === c.toLowerCase() ? 'ring-2 ring-offset-2 ring-offset-neutral-950 ring-white' : ''}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-neutral-400">Descripción (opcional)</span>
              <textarea
                rows={2}
                placeholder="Objetivo, calentamiento, progresión…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-neutral-900 border border-neutral-800 focus:border-amber-400 rounded-xl p-3 text-[15px] text-white placeholder-neutral-500 outline-none resize-none"
              />
            </label>

            <section className="space-y-2.5">
              <div className="flex items-baseline justify-between">
                <h3 className="section-label">Ejercicios · {routineExercises.length}</h3>
                {routineExercises.length > 1 && <span className="text-xs text-neutral-500">Arrastra ⋮⋮ para mover</span>}
              </div>

              {routineExercises.length === 0 ? (
                <div className="flex flex-col items-center text-center gap-2 px-6 py-8 bg-neutral-900 rounded-2xl">
                  <Dumbbell className="w-7 h-7 text-neutral-500" />
                  <p className="text-sm text-neutral-400">Añade los ejercicios de esta rutina</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {routineExercises.map((item, idx) => {
                    const ex = allExercises.find((e) => e.id === item.exerciseId);
                    const ss = item.supersetId ? labels[item.supersetId] : undefined;
                    const linked = isLinkedWithNext(routineExercises, idx);
                    const b = drag.bind(idx);
                    return (
                      <div key={`${item.exerciseId}-${idx}`} ref={b.ref} style={drag.dragging ? b.style : undefined} className="space-y-2">
                        <div className="relative bg-neutral-900 rounded-2xl p-3 space-y-3">
                          {ss && <span aria-hidden="true" className="absolute left-0 top-3 bottom-3 w-[3px] rounded-full bg-amber-400" />}
                          <div className="flex items-start gap-1.5">
                            <button
                              type="button"
                              aria-label="Mantén pulsado para mover"
                              onPointerDown={b.onPointerDown}
                              onContextMenu={b.onContextMenu}
                              style={{ touchAction: 'none' }}
                              className="w-8 h-9 -ml-1 shrink-0 flex items-center justify-center text-neutral-500 cursor-grab"
                            >
                              <GripVertical className="w-5 h-5" />
                            </button>
                            <div className="flex-1 min-w-0 pt-1.5">
                              {ss && (
                                <span className="block text-[11px] font-bold uppercase tracking-wider text-amber-400">Superserie {ss}</span>
                              )}
                              <p className="text-[15px] font-semibold text-white leading-5">{ex ? ex.name : 'Ejercicio'}</p>
                            </div>
                            <button
                              type="button"
                              aria-label="Quitar ejercicio"
                              onClick={() => handleRemoveExercise(idx)}
                              className="w-9 h-9 shrink-0 rounded-lg text-neutral-500 flex items-center justify-center active:text-[#F27A73]"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-4 gap-2">
                            <label className="block">
                              <span className="block mb-1 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Series</span>
                              <NumericInput
                                value={item.targetSets}
                                min={1}
                                max={20}
                                fallback={1}
                                onChange={(v) => handleUpdateEx(idx, 'targetSets', v)}
                                className={numberFieldClass}
                              />
                            </label>
                            <label className="block">
                              <span className="block mb-1 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Reps</span>
                              <RepRangeInput
                                min={item.repsMin}
                                max={item.repsMax}
                                onChange={({ min, max }) => handlePatchEx(idx, { repsMin: min, repsMax: max, defaultReps: max })}
                                className={numberFieldClass}
                              />
                            </label>
                            <label className="block">
                              <span className="block mb-1 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Kg</span>
                              <NumericInput
                                decimal
                                value={item.defaultWeight ?? 0}
                                min={0}
                                max={1000}
                                fallback={0}
                                emptyWhenZero
                                placeholder="—"
                                onChange={(v) => handleUpdateEx(idx, 'defaultWeight', v)}
                                className={numberFieldClass}
                              />
                            </label>
                            <label className="block">
                              <span className="block mb-1 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Desc. s</span>
                              <NumericInput
                                value={item.restSeconds ?? 90}
                                min={0}
                                max={900}
                                fallback={90}
                                onChange={(v) => handleUpdateEx(idx, 'restSeconds', v)}
                                className={numberFieldClass}
                              />
                            </label>
                          </div>

                          {/* Tipo de cada serie */}
                          <div className="space-y-1.5">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Tipo de serie</span>
                              <span className="text-[11px] text-neutral-500">Toca para cambiar</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {(() => {
                                let n = 0;
                                return fitTypes(item.setTypes, item.targetSets).map((t, si) => {
                                  const info = SET_TYPE_INFO[t];
                                  if (t !== 'calentamiento') n++;
                                  return (
                                    <button
                                      key={si}
                                      type="button"
                                      onClick={() => cycleSetType(idx, si)}
                                      aria-label={`Serie ${si + 1}: ${info.label}. Cambiar tipo`}
                                      className={`min-w-10 h-9 px-2 rounded-[10px] font-mono text-[15px] font-bold ${info.cls}`}
                                    >
                                      {info.short || n}
                                    </button>
                                  );
                                });
                              })()}
                            </div>
                            {item.setTypes?.some((t) => t !== 'normal') && (
                              <p className="text-[11px] leading-4 text-neutral-500">
                                C calentamiento · D drop set · F al fallo. El peso de calentamientos y drops se calcula solo.
                              </p>
                            )}
                          </div>

                          {ex?.equipment === 'polea' && (
                            <div className="flex items-center gap-2 text-[13px] text-neutral-400">
                              <span>Polea habitual</span>
                              <CablePicker
                                value={item.cableId}
                                onChange={(id) => handlePatchEx(idx, { cableId: id })}
                                className={`inline-flex max-w-full items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-medium ${
                                  item.cableId ? 'bg-[#0F2233] text-[#8FB4FF]' : 'border border-dashed border-neutral-600 text-neutral-400'
                                }`}
                              />
                            </div>
                          )}

                          <input
                            type="text"
                            placeholder="Nota fija (ej. asiento en el 4)"
                            value={item.notes || ''}
                            onChange={(e) => handleUpdateEx(idx, 'notes', e.target.value)}
                            maxLength={200}
                            className="w-full h-10 bg-transparent border-b border-neutral-800 focus:border-amber-400 px-0.5 text-[13px] italic text-neutral-300 placeholder-neutral-600 outline-none"
                          />
                        </div>

                        {idx < routineExercises.length - 1 && (
                          <div className="flex justify-center">
                            <button
                              type="button"
                              onClick={() => setRoutineExercises((prev) => toggleLinkWithNext(prev, idx))}
                              className={`h-7 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
                                linked ? 'bg-amber-950 text-amber-300' : 'text-neutral-500'
                              }`}
                            >
                              {linked ? <Link2Off className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                              {linked ? 'Separar superserie' : 'Unir en superserie'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => setIsPickerOpen(true)}
                className="w-full h-[52px] rounded-2xl border border-dashed border-neutral-700 text-neutral-300 text-[15px] font-semibold flex items-center justify-center gap-2 active:bg-neutral-900"
              >
                <Plus className="w-5 h-5" />
                Añadir ejercicio
              </button>
              <p className="text-xs leading-[18px] text-neutral-500">
                Reps: un número (10) o un rango (8-12). El peso solo se usa la primera vez; luego se carga el de tu última sesión.
              </p>
            </section>
          </div>
        </div>
      </form>

      <ExercisePickerModal isOpen={isPickerOpen} onClose={() => setIsPickerOpen(false)} onSelectExercise={handleAddExercise} />
    </div>
  );
};
