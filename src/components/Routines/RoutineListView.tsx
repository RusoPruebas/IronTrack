import React, { useCallback, useMemo, useState } from 'react';
import { Play, Plus, Dumbbell, Zap } from 'lucide-react';
import { RoutineTemplate, ActiveWorkout, WorkoutExercise } from '../../types/gym';
import { storage } from '../../utils/storage';
import { RoutineEditorModal } from './RoutineEditorModal';
import { RoutineDetailModal, estimateMinutes } from './RoutineDetailModal';
import { buildFromRoutineItem } from '../../utils/workoutBuilder';
import { MUSCLE_LABELS } from '../../utils/stats';
import { Chips, EmptyState } from '../ui/Sheet';
import { moveItem, useDragReorder } from '../../utils/useDragReorder';
import { haptics } from '../../utils/haptics';
import { ReviewExportModal } from '../More/ReviewExportModal';
import { MascotCard } from '../Mascot/Mascot';

interface RoutineListViewProps {
  onStartWorkout: (workout: ActiveWorkout) => void;
}

const DAY_LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

/** Lunes 00:00 de la semana actual */
const startOfWeek = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};

export const RoutineListView: React.FC<RoutineListViewProps> = ({ onStartWorkout }) => {
  const [routines, setRoutines] = useState<RoutineTemplate[]>(() => storage.getRoutines());
  const [selectedFolder, setSelectedFolder] = useState<string>('all');
  const [editingRoutine, setEditingRoutine] = useState<RoutineTemplate | null>(null);
  const [viewingRoutine, setViewingRoutine] = useState<RoutineTemplate | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [reviewFor, setReviewFor] = useState<string | null>(null);

  const allExercises = useMemo(() => storage.getExercises(), []);
  const history = useMemo(() => storage.getWorkoutHistory(), []);

  const folders = Array.from(new Set(routines.map((r) => r.folder).filter(Boolean))) as string[];
  const folder = selectedFolder !== 'all' && !folders.includes(selectedFolder) ? 'all' : selectedFolder;
  const filteredRoutines = routines.filter((r) => folder === 'all' || r.folder === folder);

  // "Hoy toca": la siguiente a la última rutina que hiciste (rotación)
  const nextRoutine = useMemo(() => {
    const usable = routines.filter((r) => r.exercises.length > 0);
    if (usable.length === 0) return null;
    const last = history.find((w) => w.routineSourceId && usable.some((r) => r.id === w.routineSourceId));
    if (!last) return usable[0];
    const i = usable.findIndex((r) => r.id === last.routineSourceId);
    return usable[(i + 1) % usable.length];
  }, [routines, history]);

  // Días entrenados esta semana
  const week = useMemo(() => {
    const monday = startOfWeek().getTime();
    const trained = new Set<number>();
    history.forEach((w) => {
      if (w.startTime >= monday) trained.add(Math.floor((w.startTime - monday) / 86400000));
    });
    const today = (new Date().getDay() + 6) % 7;
    return DAY_LETTERS.map((l, i) => ({ l, done: trained.has(i), today: i === today, future: i > today }));
  }, [history]);
  const trainedThisWeek = week.filter((d) => d.done).length;

  const musclesOf = (r: RoutineTemplate) =>
    Array.from(
      new Set(
        r.exercises
          .map((e) => allExercises.find((x) => x.id === e.exerciseId)?.category)
          .filter(Boolean)
          .map((c) => MUSCLE_LABELS[c!] || c!)
      )
    )
      .slice(0, 3)
      .join(', ');

  // Mantener pulsado y arrastrar: reordena dentro de lo que se ve (respeta la carpeta)
  const onReorder = useCallback(
    (from: number, to: number) => {
      setRoutines((prev) => {
        const visible = prev.filter((r) => folder === 'all' || r.folder === folder);
        const moved = moveItem(visible, from, to);
        // Recoloca los visibles en sus mismos huecos de la lista completa
        let k = 0;
        const next = prev.map((r) => (folder === 'all' || r.folder === folder ? moved[k++] : r));
        storage.saveRoutines(next);
        return next;
      });
    },
    [folder]
  );
  const { bind, dragging } = useDragReorder(filteredRoutines.length, onReorder);

  const handleStartEmptyWorkout = () => {
    const newWorkout: ActiveWorkout = {
      id: `workout_${Date.now()}`,
      title: 'Entrenamiento Libre',
      startTime: Date.now(),
      exercises: [],
    };
    storage.saveActiveWorkout(newWorkout);
    haptics.tap();
    onStartWorkout(newWorkout);
  };

  const handleStartRoutine = (routine: RoutineTemplate) => {
    const workoutExercises: WorkoutExercise[] = routine.exercises.map((reItem) => {
      const ex = allExercises.find((e) => e.id === reItem.exerciseId) || {
        id: reItem.exerciseId,
        name: 'Ejercicio',
        category: 'pecho' as const,
        equipment: 'barra' as const,
      };
      return buildFromRoutineItem(reItem, ex);
    });
    const newWorkout: ActiveWorkout = {
      id: `workout_${Date.now()}`,
      title: routine.title,
      startTime: Date.now(),
      routineSourceId: routine.id,
      exercises: workoutExercises,
    };
    storage.saveActiveWorkout(newWorkout);
    haptics.tap();
    onStartWorkout(newWorkout);
  };

  const handleDuplicateRoutine = (routine: RoutineTemplate) => {
    const copy: RoutineTemplate = {
      ...routine,
      id: `routine_${Date.now()}`,
      title: `${routine.title} (Copia)`,
      isPreset: false,
    };
    storage.saveRoutine(copy);
    setRoutines(storage.getRoutines());
    setViewingRoutine(copy);
  };

  const handleDeleteRoutine = (routine: RoutineTemplate) => {
    storage.deleteRoutine(routine.id);
    setRoutines(storage.getRoutines());
    setViewingRoutine(null);
  };

  const openEditor = (r: RoutineTemplate | null) => {
    setEditingRoutine(r);
    setIsEditorOpen(true);
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Título */}
      <div className="flex items-center justify-between pt-1">
        <h1 className="screen-title">Rutinas</h1>
        <button
          onClick={() => openEditor(null)}
          aria-label="Nueva rutina"
          className="w-10 h-10 rounded-xl bg-neutral-900 text-white flex items-center justify-center active:bg-neutral-800"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      {/* Hoy toca */}
      {nextRoutine && (
        <section className="bg-neutral-900 rounded-[20px] p-[18px] space-y-4">
          <button onClick={() => setViewingRoutine(nextRoutine)} className="block w-full text-left space-y-1">
            <span className="section-label text-amber-400">Hoy toca</span>
            <span className="block text-[22px] leading-7 font-bold text-white tracking-tight">{nextRoutine.title}</span>
            <span className="block text-[13px] text-neutral-400">
              {nextRoutine.exercises.length} ejercicios · ≈{estimateMinutes(nextRoutine)} min
              {musclesOf(nextRoutine) && ` · ${musclesOf(nextRoutine)}`}
            </span>
          </button>
          <button
            onClick={() => handleStartRoutine(nextRoutine)}
            className="w-full h-[50px] rounded-[14px] bg-amber-400 text-neutral-950 text-[15px] font-bold flex items-center justify-center gap-2 active:scale-[0.99]"
          >
            <Play className="w-4 h-4 fill-current" />
            Empezar entreno
          </button>
        </section>
      )}

      {/* Esta semana */}
      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between">
          <h2 className="section-label">Esta semana</h2>
          <span className="text-[13px] text-neutral-400">
            <span className="font-mono text-white font-semibold">{trainedThisWeek}</span>{' '}
            {trainedThisWeek === 1 ? 'entreno' : 'entrenos'}
          </span>
        </div>
        <MascotCard history={history} />
        <div className="grid grid-cols-7 gap-1.5">
          {week.map((d, i) => (
            <div key={i} className="flex flex-col items-center gap-1.5">
              <span className={`text-[11px] ${d.today ? 'text-white font-semibold' : 'text-neutral-500'}`}>{d.l}</span>
              <span
                className={`w-full h-9 rounded-[10px] flex items-center justify-center ${
                  d.done ? 'bg-amber-400 text-neutral-950' : d.today ? 'border border-neutral-500' : d.future ? 'bg-neutral-900/50' : 'bg-neutral-900'
                }`}
              >
                {d.done && (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                )}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Mis rutinas */}
      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between">
          <h2 className="section-label">Mis rutinas</h2>
          {filteredRoutines.length > 1 && (
            <span className="text-xs text-neutral-500">{dragging ? 'Suelta para colocarla' : 'Mantén pulsada para mover'}</span>
          )}
        </div>

        {folders.length > 0 && (
          <Chips
            value={folder}
            onChange={setSelectedFolder}
            options={[{ id: 'all', label: 'Todas' }, ...folders.map((f) => ({ id: f, label: f }))]}
          />
        )}

        {routines.length === 0 ? (
          <EmptyState
            icon={<Dumbbell className="w-6 h-6" />}
            title="Aún no tienes rutinas"
            text="Crea tu primera rutina con los ejercicios que haces normalmente."
            action={{ label: 'Crear rutina', onClick: () => openEditor(null) }}
          />
        ) : (
          <div className="bg-neutral-900 rounded-2xl">
            {filteredRoutines.map((routine, idx) => {
              const b = bind(idx);
              return (
                <button
                  key={routine.id}
                  type="button"
                  ref={b.ref}
                  onPointerDown={b.onPointerDown}
                  onContextMenu={b.onContextMenu}
                  onClickCapture={b.onClickCapture}
                  onClick={() => setViewingRoutine(routine)}
                  style={b.style}
                  data-dragging={b['data-dragging']}
                  className={`w-full flex items-center gap-3 px-4 py-3.5 text-left bg-neutral-900 first:rounded-t-2xl last:rounded-b-2xl active:bg-neutral-800/60 data-[dragging=true]:bg-neutral-800 data-[dragging=true]:rounded-2xl ${
                    idx > 0 ? 'border-t border-neutral-800' : ''
                  }`}
                >
                  <span className="w-1 h-10 rounded-full shrink-0" style={{ backgroundColor: routine.color || '#F5A524' }} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-semibold text-white truncate">{routine.title}</span>
                    <span className="block text-[13px] text-neutral-400 truncate">
                      {routine.exercises.length} ejercicios
                      {musclesOf(routine) && ` · ${musclesOf(routine)}`}
                    </span>
                  </span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8B8B93" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Entreno libre */}
      <button
        onClick={handleStartEmptyWorkout}
        className="w-full h-[52px] rounded-2xl border border-dashed border-neutral-700 text-neutral-300 text-[15px] font-semibold flex items-center justify-center gap-2 active:bg-neutral-900"
      >
        <Zap className="w-4 h-4 text-amber-400" />
        Entrenamiento libre
      </button>

      {viewingRoutine && (
        <RoutineDetailModal
          routine={viewingRoutine}
          isOpen={!!viewingRoutine}
          onClose={() => setViewingRoutine(null)}
          onStartRoutine={(r) => {
            setViewingRoutine(null);
            handleStartRoutine(r);
          }}
          onEdit={(r) => openEditor(r)}
          onDuplicate={handleDuplicateRoutine}
          onDelete={handleDeleteRoutine}
          onReview={(r) => setReviewFor(r.id)}
        />
      )}

      {reviewFor && <ReviewExportModal routineId={reviewFor} onClose={() => setReviewFor(null)} />}

      {isEditorOpen && (
        <RoutineEditorModal
          routine={editingRoutine}
          isOpen={isEditorOpen}
          onClose={() => {
            setIsEditorOpen(false);
            setEditingRoutine(null);
          }}
          onSaved={() => {
            const fresh = storage.getRoutines();
            setRoutines(fresh);
            setViewingRoutine((v) => (v ? fresh.find((r) => r.id === v.id) || null : v));
          }}
        />
      )}
    </div>
  );
};
