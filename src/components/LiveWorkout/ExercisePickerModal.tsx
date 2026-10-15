import React, { useState, useMemo } from 'react';
import { Search, X, Plus, Check, Dumbbell, Sparkles, Info } from 'lucide-react';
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
  { id: 'all', label: 'Todos los músculos' },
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
  { id: 'all', label: 'Todo equipamiento' },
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-2xl bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-2xl flex flex-col h-[90vh] max-h-[750px]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
              <Dumbbell className="w-5 h-5 text-amber-400" />
              Seleccionar Ejercicio
            </h2>
            <p className="text-xs text-neutral-400">
              {filteredExercises.length} ejercicios disponibles (sin límites)
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!isCreatingCustom && (
              <button
                onClick={() => setIsCreatingCustom(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-400/10 hover:bg-amber-400/20 text-amber-400 text-xs font-semibold rounded-xl border border-amber-400/20 transition"
              >
                <Plus className="w-4 h-4" />
                <span>Crear Ejercicio</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white flex items-center justify-center transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {isCreatingCustom ? (
          /* Custom Exercise Creation Form */
          <form onSubmit={handleCreateCustom} className="flex-1 overflow-y-auto py-4 space-y-4">
            <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                Nuevo Ejercicio Personalizado
              </h3>

              <div>
                <label className="block text-xs text-neutral-400 mb-1">Nombre del Ejercicio *</label>
                <input
                  type="text"
                  required
                  placeholder="ej. Press Inclinado en Smith a 45º"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full h-11 bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl px-3 text-sm text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-neutral-400 mb-1">Grupo Muscular Principal</label>
                  <select
                    value={customMuscle}
                    onChange={(e) => setCustomMuscle(e.target.value as MuscleGroup)}
                    className="w-full h-11 bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl px-3 text-xs text-white outline-none capitalize"
                  >
                    {MUSCLE_GROUPS.filter(m => m.id !== 'all').map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-neutral-400 mb-1">Equipamiento</label>
                  <select
                    value={customEquipment}
                    onChange={(e) => setCustomEquipment(e.target.value as EquipmentType)}
                    className="w-full h-11 bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl px-3 text-xs text-white outline-none capitalize"
                  >
                    {EQUIPMENT_OPTIONS.filter(eq => eq.id !== 'all').map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-neutral-400 mb-1">Instrucciones o notas de técnica (opcional)</label>
                <textarea
                  rows={3}
                  placeholder="Ajustes de asiento, ángulos o claves técnicas..."
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                  className="w-full bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl p-3 text-xs text-white outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreatingCustom(false)}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-medium rounded-xl transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded-xl transition shadow-md"
                >
                  Guardar y Añadir
                </button>
              </div>
            </div>
          </form>
        ) : (
          /* Normal Picker View */
          <>
            {/* Search input */}
            <div className="pt-3 pb-2">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  placeholder="Buscar por ejercicio, músculo o máquina..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-11 pl-10 pr-4 bg-neutral-950 border border-neutral-800 focus:border-amber-400 rounded-2xl text-sm text-white placeholder-neutral-500 outline-none transition"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white p-1"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Muscle Filter Horizontal Carousel */}
            <div className="flex items-center gap-1.5 overflow-x-auto py-1.5 scrollbar-none">
              {MUSCLE_GROUPS.map((group) => (
                <button
                  key={group.id}
                  onClick={() => setSelectedMuscle(group.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors shrink-0 ${
                    selectedMuscle === group.id
                      ? 'bg-amber-400 text-neutral-950 font-bold shadow-sm'
                      : 'bg-neutral-800/80 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800'
                  }`}
                >
                  {group.label}
                </button>
              ))}
            </div>

            {/* Equipment Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none">
              {EQUIPMENT_OPTIONS.map((eq) => (
                <button
                  key={eq.id}
                  onClick={() => setSelectedEquipment(eq.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors shrink-0 ${
                    selectedEquipment === eq.id
                      ? 'bg-neutral-700 text-white border border-neutral-600'
                      : 'bg-neutral-950 text-neutral-500 hover:text-neutral-300'
                  }`}
                >
                  {eq.label}
                </button>
              ))}
            </div>

            {/* Exercise List */}
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 divide-y divide-neutral-800/50">
              {filteredExercises.length === 0 ? (
                <div className="text-center py-12 space-y-3">
                  <p className="text-sm text-neutral-400">
                    No se encontraron ejercicios con estos filtros.
                  </p>
                  <button
                    onClick={() => setIsCreatingCustom(true)}
                    className="px-4 py-2 bg-amber-400 text-neutral-950 font-bold text-xs rounded-xl"
                  >
                    Crear &quot;{searchQuery || 'Ejercicio'}&quot; ahora
                  </button>
                </div>
              ) : (
                filteredExercises.map((ex) => (
                  <div
                    key={ex.id}
                    onClick={() => {
                      onSelectExercise(ex);
                      onClose();
                    }}
                    className="flex items-center justify-between p-3 rounded-2xl hover:bg-neutral-800/70 cursor-pointer active:scale-[0.99] transition group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-neutral-800 flex items-center justify-center text-neutral-300 group-hover:bg-amber-400 group-hover:text-neutral-950 transition-colors shrink-0">
                        <Dumbbell className="w-5 h-5" />
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-semibold text-white group-hover:text-amber-400 transition-colors">
                            {ex.name}
                          </h4>
                          {ex.isCustom && (
                            <span className="text-[10px] px-1.5 py-0.2 bg-purple-500/20 text-purple-300 rounded font-medium">
                              Personalizado
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-neutral-400 capitalize">
                          <span>{ex.category}</span>
                          <span>·</span>
                          <span className="text-neutral-500">{ex.equipment.replace('_', ' ')}</span>
                          {ex.secondaryMuscles && ex.secondaryMuscles.length > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-neutral-500 text-[11px]">
                                +{ex.secondaryMuscles.join(', ')}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 pl-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewExercise(ex);
                        }}
                        className="w-9 h-9 rounded-full bg-neutral-800/60 hover:bg-neutral-700 text-neutral-300 hover:text-amber-400 flex items-center justify-center transition"
                        aria-label={`Ver cómo se hace ${ex.name}`}
                        title="Ver vídeo y técnica"
                      >
                        <Info className="w-4 h-4" />
                      </button>
                      <div className="w-8 h-8 rounded-full bg-neutral-800/60 group-hover:bg-amber-400 group-hover:text-neutral-950 text-neutral-500 flex items-center justify-center transition">
                        <Check className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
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
