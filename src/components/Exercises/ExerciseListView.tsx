import React, { useState, useMemo } from 'react';
import { Search, Plus, Dumbbell, Trophy, X, Sparkles, Play, Activity } from 'lucide-react';
import { Exercise, MuscleGroup, EquipmentType } from '../../types/gym';
import { storage } from '../../utils/storage';
import { ExerciseDetailModal } from './ExerciseDetailModal';
import { ExerciseVideoModal } from './ExerciseVideoModal';
import { MuscleMap } from '../MuscleMap/MuscleMap';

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
  { id: 'all', label: 'Todo equipamiento' },
  { id: 'barra', label: 'Barra' },
  { id: 'mancuernas', label: 'Mancuernas' },
  { id: 'maquina', label: 'Máquina' },
  { id: 'polea', label: 'Polea' },
  { id: 'peso_corporal', label: 'Peso Corporal' },
  { id: 'smith', label: 'Smith / Guía' },
  { id: 'kettlebell', label: 'Kettlebell' },
];

export const ExerciseListView: React.FC = () => {
  const [exercises, setExercises] = useState<Exercise[]>(() => storage.getExercises());
  const [search, setSearch] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroup | 'all'>('all');
  const [selectedEquipment, setSelectedEquipment] = useState<EquipmentType | 'all'>('all');
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);
  const [videoModalExercise, setVideoModalExercise] = useState<Exercise | null>(null);
  const [showMuscleExplorer, setShowMuscleExplorer] = useState(false);

  // Custom modal
  const [isCreatingCustom, setIsCreatingCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState<MuscleGroup>('pecho');
  const [customEquipment, setCustomEquipment] = useState<EquipmentType>('barra');
  const [customInstructions, setCustomInstructions] = useState('');

  const prRecords = storage.getPersonalRecords();

  const filteredExercises = useMemo(() => {
    return exercises.filter((ex) => {
      const matchSearch =
        ex.name.toLowerCase().includes(search.toLowerCase()) ||
        ex.category.toLowerCase().includes(search.toLowerCase()) ||
        ex.equipment.toLowerCase().includes(search.toLowerCase());

      const matchMuscle =
        selectedMuscle === 'all' ||
        ex.category === selectedMuscle ||
        ex.secondaryMuscles?.includes(selectedMuscle as MuscleGroup);

      const matchEquip =
        selectedEquipment === 'all' || ex.equipment === selectedEquipment;

      return matchSearch && matchMuscle && matchEquip;
    });
  }, [exercises, search, selectedMuscle, selectedEquipment]);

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
    setSelectedExercise(newEx);
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
            Catálogo de Ejercicios
          </h1>
          <p className="text-xs text-neutral-400">
            {exercises.length} ejercicios registrados con técnica, 1RM y registro de récords.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowMuscleExplorer(!showMuscleExplorer)}
            className={`px-3.5 py-2.5 rounded-2xl text-xs font-semibold border transition flex items-center gap-1.5 ${
              showMuscleExplorer
                ? 'bg-amber-400 text-neutral-950 border-amber-400 font-bold shadow-md shadow-amber-400/20'
                : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border-neutral-800'
            }`}
          >
            <Activity className="w-4 h-4 text-amber-400" />
            <span>{showMuscleExplorer ? 'Ocultar Mapa' : 'Mapa Muscular'}</span>
          </button>

          <button
            onClick={() => setIsCreatingCustom(true)}
            className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded-2xl shadow-lg shadow-amber-400/20 active:scale-95 transition flex items-center gap-1.5 shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Crear Ejercicio</span>
          </button>
        </div>
      </div>

      {/* Interactive Muscle Explorer Drawer */}
      {showMuscleExplorer && (
        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-3xl space-y-3 animate-in fade-in duration-200">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-white">Explorador de Anatomía & Músculos</span>
              <span className="text-[11px] text-neutral-400 hidden sm:inline">
                · Toca un músculo para filtrar automáticamente los ejercicios
              </span>
            </div>
            {selectedMuscle !== 'all' && (
              <button
                onClick={() => setSelectedMuscle('all')}
                className="text-amber-400 hover:underline text-xs font-medium"
              >
                Limpiar filtro ({selectedMuscle})
              </button>
            )}
          </div>
          <div className="flex justify-center">
            <MuscleMap
              primaryMuscle={selectedMuscle !== 'all' ? selectedMuscle : undefined}
              mode="highlight"
              size="md"
              interactive={true}
              onSelectMuscle={(m) => setSelectedMuscle(m)}
              showToggle={true}
            />
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
        <input
          type="text"
          placeholder="Buscar ejercicio por nombre, grupo muscular o equipo..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full h-11 pl-10 pr-10 bg-neutral-900 border border-neutral-800 focus:border-amber-400 rounded-2xl text-xs sm:text-sm text-white placeholder-neutral-500 outline-none transition"
        />
        {search && (
          <button
            onClick={() => setSearch('')}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Muscle Filter Carousel */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        {MUSCLE_GROUPS.map((m) => (
          <button
            key={m.id}
            onClick={() => setSelectedMuscle(m.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors shrink-0 ${
              selectedMuscle === m.id
                ? 'bg-amber-400 text-neutral-950 font-bold shadow-sm'
                : 'bg-neutral-900 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Equipment Filter Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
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

      {/* Exercise Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {filteredExercises.map((exercise) => {
          const pr = prRecords[exercise.id];
          return (
            <div
              key={exercise.id}
              onClick={() => setSelectedExercise(exercise)}
              className="p-4 bg-neutral-900/90 border border-neutral-800/80 hover:border-neutral-700 rounded-3xl cursor-pointer hover:bg-neutral-850 active:scale-[0.99] transition-all flex flex-col justify-between space-y-3 group"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-white group-hover:text-amber-400 transition-colors leading-snug">
                    {exercise.name}
                  </h3>
                  {pr && (
                    <span className="font-mono text-[11px] font-bold text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-lg border border-amber-400/20 shrink-0 flex items-center gap-1">
                      <Trophy className="w-3 h-3" />
                      {pr.maxWeight}kg
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 text-[11px] text-neutral-400 capitalize">
                  <span>{exercise.category}</span>
                  <span>·</span>
                  <span className="text-neutral-500">{exercise.equipment.replace('_', ' ')}</span>
                  {exercise.isCustom && (
                    <span className="text-[10px] text-purple-400">· Custom</span>
                  )}
                </div>
              </div>

              {exercise.instructions && (
                <p className="text-[11px] text-neutral-500 line-clamp-2 leading-relaxed">
                  {exercise.instructions}
                </p>
              )}

              {/* Card Footer: Quick Actions */}
              <div className="pt-2 border-t border-neutral-800/60 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setVideoModalExercise(exercise);
                  }}
                  className="px-2.5 py-1 bg-neutral-800/80 hover:bg-neutral-700 text-amber-400 hover:text-amber-300 rounded-lg text-[11px] font-medium flex items-center gap-1.5 transition"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Ver Video</span>
                </button>
                <span className="text-[11px] text-neutral-500 group-hover:text-neutral-300 transition">
                  Ver Detalles & Rango →
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Detail Modal */}
      {selectedExercise && (
        <ExerciseDetailModal
          exercise={selectedExercise}
          isOpen={true}
          onClose={() => setSelectedExercise(null)}
        />
      )}

      {/* Direct Video Player Modal */}
      {videoModalExercise && (
        <ExerciseVideoModal
          exercise={videoModalExercise}
          isOpen={!!videoModalExercise}
          onClose={() => setVideoModalExercise(null)}
        />
      )}

      {/* Custom Exercise Creator Modal */}
      {isCreatingCustom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                Crear Ejercicio Personalizado
              </h3>
              <button
                onClick={() => setIsCreatingCustom(false)}
                className="p-1 text-neutral-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCustom} className="space-y-3 text-xs">
              <div>
                <label className="block text-neutral-400 mb-1">Nombre *</label>
                <input
                  type="text"
                  required
                  placeholder="ej. Press Francés Inclinado con Mancuernas"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full h-10 bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-sm text-white outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-400 mb-1">Músculo</label>
                  <select
                    value={customMuscle}
                    onChange={(e) => setCustomMuscle(e.target.value as MuscleGroup)}
                    className="w-full h-10 bg-neutral-950 border border-neutral-700 rounded-xl px-2 text-white outline-none capitalize"
                  >
                    {MUSCLE_GROUPS.filter(m => m.id !== 'all').map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-neutral-400 mb-1">Equipamiento</label>
                  <select
                    value={customEquipment}
                    onChange={(e) => setCustomEquipment(e.target.value as EquipmentType)}
                    className="w-full h-10 bg-neutral-950 border border-neutral-700 rounded-xl px-2 text-white outline-none capitalize"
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
                <label className="block text-neutral-400 mb-1">Instrucciones o técnica</label>
                <textarea
                  rows={3}
                  placeholder="Consejos de postura o agarre..."
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-xl p-2.5 text-white outline-none focus:border-amber-400 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreatingCustom(false)}
                  className="px-4 py-2 bg-neutral-800 text-neutral-300 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-400 text-neutral-950 font-bold rounded-xl shadow"
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
