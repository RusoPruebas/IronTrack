import React, { useState } from 'react';
import { X, Plus, Trash2, Dumbbell, Folder, Sparkles, ChevronUp, ChevronDown } from 'lucide-react';
import { RoutineTemplate, Exercise } from '../../types/gym';
import { storage } from '../../utils/storage';
import { ExercisePickerModal } from '../LiveWorkout/ExercisePickerModal';
import { NumericInput } from '../common/NumericInput';
import { RepRangeInput } from '../common/RepRangeInput';
import { CablePicker } from '../common/CablePicker';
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
    'w-full bg-neutral-900 border border-neutral-800 focus:border-amber-400 rounded-lg px-1 py-1.5 text-center font-mono font-bold text-white outline-none';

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

  const handleMoveExercise = (index: number, dir: -1 | 1) => {
    setRoutineExercises((prev) => {
      const to = index + dir;
      if (to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[to]] = [next[to], next[index]];
      return cleanSupersets(next);
    });
  };

  const handlePatchEx = (index: number, patch: Record<string, unknown>) => {
    setRoutineExercises((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const handleUpdateEx = (index: number, field: string, value: number | string) => {
    setRoutineExercises((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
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
      })),
      isPreset: routine?.isPreset,
    };

    storage.saveRoutine(saved);
    onSaved(saved);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-xl bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-2xl flex flex-col h-[90vh] max-h-[750px]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
          <div className="flex items-center gap-2">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center text-white"
              style={{ backgroundColor: color }}
            >
              <Sparkles className="w-4 h-4 text-neutral-950" />
            </div>
            <h2 className="text-base font-bold text-white tracking-tight">
              {routine ? 'Editar Rutina' : 'Crear Nueva Rutina'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
          {/* Title */}
          <div>
            <label className="block text-xs text-neutral-400 mb-1">Nombre de la Rutina *</label>
            <input
              type="text"
              required
              placeholder="ej. Push Day Pesado (Fuerza)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-11 bg-neutral-950 border border-neutral-800 focus:border-amber-400 rounded-xl px-3 text-sm font-semibold text-white outline-none"
            />
          </div>

          {/* Description & Folder */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-neutral-400 mb-1 flex items-center gap-1">
                <Folder className="w-3.5 h-3.5" /> Carpeta / Grupo
              </label>
              <input
                type="text"
                placeholder="ej. Push Pull Legs"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                className="w-full h-10 bg-neutral-950 border border-neutral-800 focus:border-amber-400 rounded-xl px-3 text-xs text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Color de etiqueta</label>
              <div className="flex items-center gap-2 h-10">
                {['#f59e0b', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899', '#ef4444'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-6 h-6 rounded-full transition-all ${
                      color === c ? 'scale-125 ring-2 ring-white' : 'opacity-70 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs text-neutral-400 mb-1">Descripción u objetivo (opcional)</label>
            <textarea
              rows={2}
              placeholder="Notas de calentamiento, progresión semanal, etc."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-neutral-950 border border-neutral-800 focus:border-amber-400 rounded-xl p-2.5 text-xs text-white outline-none resize-none"
            />
          </div>

          {/* Exercises Section */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-neutral-300 uppercase tracking-wider">
                Ejercicios ({routineExercises.length})
              </span>
              <button
                type="button"
                onClick={() => setIsPickerOpen(true)}
                className="px-3 py-1.5 bg-amber-400/10 hover:bg-amber-400/20 text-amber-400 text-xs font-semibold rounded-xl border border-amber-400/20 transition flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Añadir Ejercicio</span>
              </button>
            </div>

            {routineExercises.length === 0 ? (
              <div className="p-8 bg-neutral-950 border border-dashed border-neutral-800 rounded-2xl text-center space-y-2">
                <Dumbbell className="w-8 h-8 mx-auto text-neutral-600" />
                <p className="text-xs text-neutral-400">
                  Añade los ejercicios que formarán parte de esta rutina
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {routineExercises.map((item, idx) => {
                  const ex = allExercises.find((e) => e.id === item.exerciseId);
                  const ssLabel = item.supersetId ? supersetLabels(routineExercises)[item.supersetId] : undefined;
                  const linked = isLinkedWithNext(routineExercises, idx);
                  return (
                    <React.Fragment key={`${item.exerciseId}-${idx}`}>
                    <div
                      className={`p-3 bg-neutral-950 border rounded-2xl space-y-2 ${
                        ssLabel ? 'border-violet-500/50' : 'border-neutral-800'
                      }`}
                    >
                      {ssLabel && (
                        <span className="inline-block text-[10px] font-bold uppercase tracking-wide text-violet-300 bg-violet-500/15 border border-violet-500/30 rounded-md px-1.5 py-px">
                          Superserie {ssLabel}
                        </span>
                      )}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 shrink-0 rounded-lg bg-neutral-800 text-neutral-400 font-mono text-[10px] flex items-center justify-center font-bold">
                            {idx + 1}
                          </span>
                          <span className="text-xs font-bold text-white leading-tight line-clamp-2">
                            {ex ? ex.name : 'Ejercicio'}
                          </span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            aria-label="Subir ejercicio"
                            disabled={idx === 0}
                            onClick={() => handleMoveExercise(idx, -1)}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 disabled:opacity-25 disabled:hover:bg-transparent"
                          >
                            <ChevronUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Bajar ejercicio"
                            disabled={idx === routineExercises.length - 1}
                            onClick={() => handleMoveExercise(idx, 1)}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 disabled:opacity-25 disabled:hover:bg-transparent"
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Quitar ejercicio"
                            onClick={() => handleRemoveExercise(idx)}
                            className="text-neutral-500 hover:text-rose-400 p-1.5 ml-0.5"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Series, Reps, Peso, Descanso */}
                      <div className="grid grid-cols-4 gap-2 text-[11px]">
                        <label className="block">
                          <span className="text-neutral-500 block mb-0.5">Series</span>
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
                          <span className="text-neutral-500 block mb-0.5">Reps</span>
                          <RepRangeInput
                            min={item.repsMin}
                            max={item.repsMax}
                            onChange={({ min, max }) =>
                              handlePatchEx(idx, { repsMin: min, repsMax: max, defaultReps: max })
                            }
                            className={numberFieldClass}
                          />
                        </label>
                        <label className="block">
                          <span className="text-neutral-500 block mb-0.5">Peso (kg)</span>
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
                          <span className="text-neutral-500 block mb-0.5">Desc. (s)</span>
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
                      <p className="text-[10px] text-neutral-600 -mt-1">
                        Reps: un número (10) o un rango (8-12). El peso solo se usa si aún no has hecho este
                        ejercicio; si no, se carga el de tu última sesión.
                      </p>

                      {ex?.equipment === 'polea' && (
                        <div className="flex items-center gap-2 text-[11px] text-neutral-500">
                          <span>Polea habitual:</span>
                          <CablePicker
                            value={item.cableId}
                            onChange={(id) => handlePatchEx(idx, { cableId: id })}
                          />
                        </div>
                      )}

                      {/* Notas del ejercicio */}
                      <input
                        type="text"
                        placeholder="Nota (ej. asiento en el 4, agarre cerrado...)"
                        value={item.notes || ''}
                        onChange={(e) => handleUpdateEx(idx, 'notes', e.target.value)}
                        maxLength={200}
                        className="w-full bg-neutral-900 border border-neutral-800 focus:border-amber-400/60 rounded-lg px-2.5 py-1.5 text-[11px] text-neutral-200 placeholder-neutral-600 outline-none"
                      />
                    </div>
                    {idx < routineExercises.length - 1 && (
                      <div className="flex justify-center -my-1">
                        <button
                          type="button"
                          onClick={() => setRoutineExercises((prev) => toggleLinkWithNext(prev, idx))}
                          className={`px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 border ${
                            linked
                              ? 'bg-violet-500/15 text-violet-300 border-violet-500/40'
                              : 'bg-neutral-900 text-neutral-500 border-neutral-800'
                          }`}
                        >
                          {linked ? <Link2Off className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                          {linked ? 'Separar superserie' : 'Unir en superserie'}
                        </button>
                      </div>
                    )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="pt-4 border-t border-neutral-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-medium rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={routineExercises.length === 0}
              className={`px-5 py-2 text-xs font-bold rounded-xl transition shadow-md ${
                routineExercises.length > 0
                  ? 'bg-amber-400 hover:bg-amber-300 text-neutral-950 active:scale-95'
                  : 'bg-neutral-800 text-neutral-500 cursor-not-allowed'
              }`}
            >
              Guardar Rutina
            </button>
          </div>
        </form>
      </div>

      {/* Exercise Picker Modal */}
      <ExercisePickerModal
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        onSelectExercise={handleAddExercise}
      />
    </div>
  );
};
