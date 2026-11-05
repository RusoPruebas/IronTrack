import React, { useState, useMemo } from 'react';
import { Search, X, Plus, Info, ChevronLeft } from 'lucide-react';
import { MUSCLE_LABELS } from '../../utils/stats';
import { Exercise, MuscleGroup, EquipmentType } from '../../types/gym';
import { storage } from '../../utils/storage';
import { ExerciseVideoModal } from '../Exercises/ExerciseVideoModal';

interface ExercisePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectExercise: (exercise: Exercise) => void;
  excludedIds?: string[];
}

const MUSCLE_GROUPS: { id: MuscleGroup | 'all'; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'pecho', label: 'Pecho' },
  { id: 'espalda', label: 'Espalda' },
  { id: 'hombros', label: 'Hombros' },
  { id: 'cuadriceps', label: 'Cuádriceps' },
  { id: 'isquios', label: 'Isquios' },
  { id: 'gluteos', label: 'Glúteos' },
  { id: 'biceps', label: 'Bíceps' },
  { id: 'triceps', label: 'Tríceps' },
  { id: 'gemelos', label: 'Gemelos' },
  { id: 'core', label: 'Core / Abs' },
  { id: 'trapecio', label: 'Trapecio' },
  { id: 'antebrazos', label: 'Antebrazos' },
  { id: 'cardio', label: 'Cardio' },
];

const EQUIPMENT_OPTIONS: { id: EquipmentType | 'all'; label: string }[] = [
  { id: 'all', label: 'Cualquier material' },
  { id: 'barra', label: 'Barra' },
  { id: 'mancuernas', label: 'Mancuernas' },
  { id: 'maquina', label: 'Máquina' },
  { id: 'polea', label: 'Polea' },
  { id: 'peso_corporal', label: 'Peso Corporal' },
  { id: 'smith', label: 'Multipower' },
  { id: 'kettlebell', label: 'Kettlebell' },
];

export const ExercisePickerModal: React.FC<ExercisePickerModalProps> = ({
  isOpen,
  onClose,
  onSelectExercise,
  excludedIds = [],
}) => {
  const [exercises, setExercises] = useState<Exercise[]>(() => storage.getExercises());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroup | 'all'>('all');
  const [selectedEquipment, setSelectedEquipment] = useState<EquipmentType | 'all'>('all');
  const [previewExercise, setPreviewExercise] = useState<Exercise | null>(null);

  // New custom exercise state
  const [isCreatingCustom, setIsCreatingCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState<MuscleGroup>('pecho');
  const [customEquipment, setCustomEquipment] = useState<EquipmentType>('barra');
  const [customInstructions, setCustomInstructions] = useState('');

  const filteredExercises = useMemo(() => {
    return exercises.filter((ex) => {
      if (excludedIds.includes(ex.id)) return false;

      const matchesSearch =
        ex.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ex.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ex.equipment.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesMuscle =
        selectedMuscle === 'all' ||
        ex.category === selectedMuscle ||
        ex.secondaryMuscles?.includes(selectedMuscle as MuscleGroup);

      const matchesEquipment =
        selectedEquipment === 'all' || ex.equipment === selectedEquipment;

      return matchesSearch && matchesMuscle && matchesEquipment;
    });
  }, [exercises, searchQuery, selectedMuscle, selectedEquipment, excludedIds]);

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;

    const newEx: Exercise = {
      id: `custom_${Date.now()}`,
      name: customName.trim(),
      category: customMuscle,
      equipment: customEquipment,
      instructions: customInstructions.trim() || undefined,
      isCustom: true,
    };

    storage.saveCustomExercise(newEx);
    setExercises(storage.getExercises());
    setIsCreatingCustom(false);
    setCustomName('');
    setCustomInstructions('');

    // Automatically select the newly created exercise
    onSelectExercise(newEx);
    onClose();
  };

  if (!isOpen) return null;

  const fieldCls =
    'w-full h-12 bg-neutral-900 border border-neutral-800 focus:border-amber-400 rounded-xl px-3.5 text-[15px] text-white placeholder-neutral-500 outline-none';
  const eqLabel = (id: string) => EQUIPMENT_OPTIONS.find((e) => e.id === id)?.label || id.replace('_', ' ');
  const chip = (on: boolean) =>
    `shrink-0 h-[34px] px-3.5 rounded-[10px] text-[13px] whitespace-nowrap ${on ? 'bg-neutral-100 text-neutral-950 font-semibold' : 'bg-neutral-900 text-neutral-400'}`;

  return (
    <div className="fixed inset-0 z-[65] bg-neutral-950 flex flex-col animate-sheet">
      <header className="shrink-0" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="max-w-2xl mx-auto h-14 px-3 grid grid-cols-[auto_1fr_auto] items-center gap-2">
          <button
            onClick={() => (isCreatingCustom ? setIsCreatingCustom(false) : onClose())}
            className="h-10 px-1 flex items-center gap-0.5 text-[15px] text-neutral-400"
          >
            {isCreatingCustom ? (
              <>
                <ChevronLeft className="w-5 h-5" />
                Volver
              </>
            ) : (
              'Cerrar'
            )}
          </button>
          <h2 className="text-center text-[15px] font-semibold text-white">{isCreatingCustom ? 'Nuevo ejercicio' : 'Añadir ejercicio'}</h2>
          {!isCreatingCustom ? (
            <button onClick={() => setIsCreatingCustom(true)} className="h-10 px-1 text-[15px] font-semibold text-amber-400">
              Crear
            </button>
          ) : (
            <span className="w-12" />
          )}
        </div>
      </header>

      {isCreatingCustom ? (
        <form onSubmit={handleCreateCustom} className="flex-1 overflow-y-auto">
          <div className="max-w-2xl mx-auto px-4 pt-2 pb-8 space-y-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-neutral-400">Nombre</span>
              <input
                type="text"
                required
                autoFocus
                placeholder="Ej. Press inclinado en multipower"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className={fieldCls}
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-neutral-400">Músculo</span>
                <select value={customMuscle} onChange={(e) => setCustomMuscle(e.target.value as MuscleGroup)} className={fieldCls}>
                  {MUSCLE_GROUPS.filter((m) => m.id !== 'all').map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-neutral-400">Material</span>
                <select value={customEquipment} onChange={(e) => setCustomEquipment(e.target.value as EquipmentType)} className={fieldCls}>
                  {EQUIPMENT_OPTIONS.filter((eq) => eq.id !== 'all').map((eq) => (
                    <option key={eq.id} value={eq.id}>
                      {eq.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-neutral-400">Técnica (opcional)</span>
              <textarea
                rows={3}
                placeholder="Ajustes de asiento, ángulos, claves…"
                value={customInstructions}
                onChange={(e) => setCustomInstructions(e.target.value)}
                className="w-full bg-neutral-900 border border-neutral-800 focus:border-amber-400 rounded-xl p-3 text-[15px] text-white placeholder-neutral-500 outline-none resize-none"
              />
            </label>
            <button type="submit" className="w-full h-[54px] rounded-[14px] bg-amber-400 text-neutral-950 text-base font-bold">
              Guardar y añadir
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="shrink-0 max-w-2xl w-full mx-auto px-4 space-y-2.5 pb-2.5">
            <div className="relative">
              <Search className="w-[18px] h-[18px] absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                type="text"
                enterKeyHint="search"
                placeholder={`Buscar entre ${exercises.length} ejercicios`}
                aria-label="Buscar ejercicio"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-11 pl-10 pr-10 bg-neutral-900 rounded-xl text-[15px] text-white placeholder-neutral-500 outline-none border border-transparent focus:border-neutral-700"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  aria-label="Borrar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-neutral-400"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="flex gap-1.5 overflow-x-auto scrollbar-none -mx-4 px-4">
              {MUSCLE_GROUPS.map((g) => (
                <button key={g.id} onClick={() => setSelectedMuscle(g.id)} className={chip(selectedMuscle === g.id)}>
                  {g.label}
                </button>
              ))}
            </div>
            <div className="flex gap-1.5 overflow-x-auto scrollbar-none -mx-4 px-4">
              {EQUIPMENT_OPTIONS.map((eq) => (
                <button
                  key={eq.id}
                  onClick={() => setSelectedEquipment(eq.id)}
                  className={`shrink-0 h-7 px-2.5 rounded-lg text-xs whitespace-nowrap ${
                    selectedEquipment === eq.id ? 'bg-neutral-700 text-white font-semibold' : 'text-neutral-500'
                  }`}
                >
                  {eq.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            <div className="max-w-2xl mx-auto px-4" style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}>
              {filteredExercises.length === 0 ? (
                <div className="flex flex-col items-center text-center gap-3 py-12">
                  <p className="text-sm text-neutral-400">No hay ejercicios con estos filtros.</p>
                  <button
                    onClick={() => {
                      setCustomName(searchQuery);
                      setIsCreatingCustom(true);
                    }}
                    className="h-11 px-5 rounded-xl bg-amber-400 text-neutral-950 text-sm font-bold"
                  >
                    Crear «{searchQuery || 'ejercicio'}»
                  </button>
                </div>
              ) : (
                <div className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800 overflow-hidden">
                  {filteredExercises.map((ex) => (
                    <div key={ex.id} className="flex items-center">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectExercise(ex);
                          onClose();
                        }}
                        className="flex-1 min-w-0 flex items-center gap-3 pl-4 py-3 text-left active:bg-neutral-800/60"
                      >
                        <span className="w-9 h-9 shrink-0 rounded-[10px] bg-neutral-800 text-neutral-300 flex items-center justify-center">
                          <Plus className="w-[18px] h-[18px]" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[15px] text-white leading-5">
                            {ex.name}
                            {ex.isCustom && <span className="ml-1.5 text-[11px] text-[#B8A4F5]">tuyo</span>}
                          </span>
                          <span className="block text-[13px] text-neutral-500 truncate">
                            {MUSCLE_LABELS[ex.category] || ex.category} · {eqLabel(ex.equipment)}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewExercise(ex)}
                        className="w-12 h-12 shrink-0 flex items-center justify-center text-neutral-500"
                        aria-label={`Ver cómo se hace ${ex.name}`}
                      >
                        <Info className="w-[18px] h-[18px]" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {previewExercise && (
        <ExerciseVideoModal
          exercise={previewExercise}
          isOpen={true}
          onClose={() => setPreviewExercise(null)}
          onAdd={() => {
            onSelectExercise(previewExercise);
            setPreviewExercise(null);
            onClose();
          }}
        />
      )}
    </div>
  );
};
