import React, { useCallback, useMemo, useState } from 'react';
import { Play, Plus, Dumbbell, Zap, CalendarDays, Check, MapPin } from 'lucide-react';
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
import { WeekPlanModal } from './WeekPlanModal';
import { GymSheet } from '../Gyms/GymSheet';
import { ShareRoutineSheet } from '../Share/ShareRoutineSheet';
import { AddRoutineSheet } from '../Share/AddRoutineSheet';
import { ReceiveRoutineModal } from '../Share/ReceiveRoutineModal';
import { takeCodeFromUrl } from '../../utils/routineShare';
import { WrappedModal } from '../Wrapped/WrappedModal';
import { pendingWrapped, periodTitle, WrappedPeriod } from '../../utils/wrapped';
import { getMascot } from '../../utils/mascot';
import { MascotArt } from '../Mascot/Mascot';
import { activePlan, DAY_LETTERS, DAY_NAMES, rotationNext, startOfWeek, todayStatus, weekdayIndex, whenLabel } from '../../utils/schedule';

interface RoutineListViewProps {
  onStartWorkout: (workout: ActiveWorkout) => void;
}

export const RoutineListView: React.FC<RoutineListViewProps> = ({ onStartWorkout }) => {
  const [routines, setRoutines] = useState<RoutineTemplate[]>(() => storage.getRoutines());
  const [selectedFolder, setSelectedFolder] = useState<string>('all');
  const [editingRoutine, setEditingRoutine] = useState<RoutineTemplate | null>(null);
  const [viewingRoutine, setViewingRoutine] = useState<RoutineTemplate | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [reviewFor, setReviewFor] = useState<string | null>(null);
  const [shareFor, setShareFor] = useState<RoutineTemplate | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [receiveCode, setReceiveCode] = useState<string | null>(() => takeCodeFromUrl());
  const [planOpen, setPlanOpen] = useState(false);
  const [gymOpen, setGymOpen] = useState(false);
  const [gymName, setGymName] = useState(() => storage.getCurrentGym()?.name);
  const [planRev, setPlanRev] = useState(0);
  const [wrapped, setWrapped] = useState<WrappedPeriod | null>(null);
  const [wrappedRev, setWrappedRev] = useState(0);

  const allExercises = useMemo(() => storage.getExercises(), []);
  const history = useMemo(() => storage.getWorkoutHistory(), []);

  const folders = Array.from(new Set(routines.map((r) => r.folder).filter(Boolean))) as string[];
  const folder = selectedFolder !== 'all' && !folders.includes(selectedFolder) ? 'all' : selectedFolder;
  const filteredRoutines = routines.filter((r) => folder === 'all' || r.folder === folder);

  // "Hoy toca": con "Tu semana", lo que toca hoy; sin plan, la siguiente a la última que hiciste (rotación)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const status = useMemo(() => todayStatus(routines, history), [routines, history, planRev]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const plan = useMemo(() => activePlan(routines), [routines, planRev]);
  const nextRoutine = useMemo(() => (status ? null : rotationNext(routines, history)), [status, routines, history]);

  // Días entrenados esta semana (y lo previsto en el plan)
  const week = useMemo(() => {
    const monday = startOfWeek().getTime();
    const trained = new Set<number>();
    history.forEach((w) => {
      if (w.startTime >= monday) trained.add(Math.floor((w.startTime - monday) / 86400000));
    });
    const today = weekdayIndex();
    return DAY_LETTERS.map((l, i) => {
      const planned = plan?.days[i] ? routines.find((r) => r.id === plan.days[i]) : undefined;
      return { l, done: trained.has(i), today: i === today, future: i > today, planned };
    });
  }, [history, plan, routines]);
  const trainedThisWeek = week.filter((d) => d.done).length;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const readyWrapped = useMemo(() => pendingWrapped(history), [history, wrappedRev]);
  const mascotNow = useMemo(() => getMascot(history), [history]);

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
        <span className="min-w-0">
          <h1 className="screen-title">Rutinas</h1>
          {gymName && (
            <button onClick={() => setGymOpen(true)} className="-mt-0.5 flex items-center gap-1 text-[13px] font-semibold text-neutral-400 active:text-white">
              <MapPin className="w-3.5 h-3.5 text-amber-400" />
              {gymName}
            </button>
          )}
        </span>
        <span className="flex items-center gap-2">
        <button
          onClick={() => setPlanOpen(true)}
          className="h-10 px-3 rounded-xl bg-neutral-900 text-white text-[13px] font-semibold flex items-center gap-1.5 active:bg-neutral-800"
        >
          <CalendarDays className="w-4 h-4" />
          Tu semana
        </button>
        <button
          onClick={() => setAddOpen(true)}
          aria-label="Nueva rutina"
          className="w-10 h-10 rounded-xl bg-neutral-900 text-white flex items-center justify-center active:bg-neutral-800"
        >
          <Plus className="w-5 h-5" />
        </button>
        </span>
      </div>

      {/* Resumen del mes listo */}
      {readyWrapped && (
        <button
          onClick={() => setWrapped(readyWrapped)}
          className="w-full flex items-center gap-3 pl-2 pr-4 py-2 rounded-[20px] bg-amber-400 text-neutral-950 text-left active:scale-[0.99]"
        >
          <span className="w-16 h-16 rounded-2xl bg-neutral-950 flex items-center justify-center shrink-0">
            <MascotArt stage={mascotNow.stage} size={58} />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[11px] font-extrabold tracking-[0.12em] uppercase text-[#3A2A08]">Ya está aquí</span>
            <span className="block text-[18px] leading-6 font-extrabold">{periodTitle(readyWrapped)} en IronTrack</span>
            <span className="block text-[13px] font-semibold text-[#3A2A08]">Días, kilos, récords y tu mancuerna</span>
          </span>
          <Play className="w-5 h-5 fill-current shrink-0" />
        </button>
      )}

      {/* Hoy toca */}
      {(() => {
        const r = status ? (status.kind === 'train' ? status.routine : null) : nextRoutine;
        if (r) {
          const shifted = status?.kind === 'train' && status.shifted;
          return (
            <section className="bg-neutral-900 rounded-[20px] p-[18px] space-y-4">
              <button onClick={() => setViewingRoutine(r)} className="block w-full text-left space-y-1">
                <span className="section-label text-amber-400">{shifted ? `Te quedó pendiente del ${DAY_NAMES[status.fromDay!].toLowerCase()}` : 'Hoy toca'}</span>
                <span className="block text-[22px] leading-7 font-bold text-white tracking-tight">{r.title}</span>
                <span className="block text-[13px] text-neutral-400">
                  {r.exercises.length} ejercicios · ≈{estimateMinutes(r)} min
                  {musclesOf(r) && ` · ${musclesOf(r)}`}
                </span>
              </button>
              <button
                onClick={() => handleStartRoutine(r)}
                className="w-full h-[50px] rounded-[14px] bg-amber-400 text-neutral-950 text-[15px] font-bold flex items-center justify-center gap-2 active:scale-[0.99]"
              >
                <Play className="w-4 h-4 fill-current" />
                Empezar entreno
              </button>
            </section>
          );
        }
        if (!status || status.kind === 'train') return null;
        const next = status.next;
        const dayName = DAY_NAMES[weekdayIndex()].toLowerCase();
        return (
          <section className="bg-neutral-900 rounded-[20px] p-[18px] space-y-4">
            <div className="space-y-1">
              <span className="section-label">Hoy, {dayName}</span>
              {status.kind === 'done' ? (
                <>
                  <span className="flex items-center gap-2 text-[22px] leading-7 font-bold text-white tracking-tight">
                    <span className="w-7 h-7 rounded-lg bg-[#3FB68B] text-neutral-950 flex items-center justify-center">
                      <Check className="w-4 h-4" strokeWidth={3} />
                    </span>
                    {status.routine.title} hecho
                  </span>
                  {next && (
                    <span className="block text-sm text-neutral-400">
                      {whenLabel(next) === 'mañana' ? 'Mañana' : `${whenLabel(next).charAt(0).toUpperCase()}${whenLabel(next).slice(1)}`} te toca{' '}
                      <b className="text-white">{next.routine.title}</b>.
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="block text-[22px] leading-7 font-bold text-white tracking-tight">Toca descansar</span>
                  <span className="block text-sm leading-5 text-neutral-400">
                    {status.weekPlanned > 0 && status.weekDone >= status.weekPlanned
                      ? `Semana completa: ${status.weekDone} de ${status.weekPlanned}. `
                      : status.weekPlanned > 0
                        ? `Llevas ${status.weekDone} de ${status.weekPlanned} esta semana. `
                        : ''}
                    {next && (
                      <>
                        {whenLabel(next) === 'mañana' ? 'Mañana' : `${whenLabel(next).charAt(0).toUpperCase()}${whenLabel(next).slice(1)}`} te toca{' '}
                        <b className="text-white">{next.routine.title}</b>.
                      </>
                    )}
                  </span>
                </>
              )}
            </div>
            {status.kind === 'rest' && next && (
              <button
                onClick={() => handleStartRoutine(next.routine)}
                className="w-full h-[46px] rounded-[14px] bg-neutral-800 text-white text-[15px] font-semibold active:bg-neutral-700"
              >
                Entrenar igualmente
              </button>
            )}
          </section>
        );
      })()}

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
                className={`w-full h-9 rounded-[10px] flex items-center justify-center text-[11px] font-bold ${
                  d.done ? 'bg-amber-400 text-neutral-950' : d.today ? 'border border-neutral-500' : d.future ? 'bg-neutral-900/50' : 'bg-neutral-900'
                }`}
                style={!d.done && d.planned ? { boxShadow: `inset 0 -3px 0 ${d.planned.color || '#F5A524'}` } : undefined}
                title={d.planned ? d.planned.title : undefined}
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
          onShare={(r) => setShareFor(r)}
        />
      )}

      <ShareRoutineSheet routine={shareFor} onClose={() => setShareFor(null)} />
      <AddRoutineSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreate={() => {
          setAddOpen(false);
          openEditor(null);
        }}
        onCode={(c) => {
          setAddOpen(false);
          setReceiveCode(c);
        }}
      />
      {receiveCode && (
        <ReceiveRoutineModal
          code={receiveCode}
          onClose={() => setReceiveCode(null)}
          onSaved={(r) => {
            setReceiveCode(null);
            setRoutines(storage.getRoutines());
            setViewingRoutine(r);
          }}
          onStart={(r) => {
            setReceiveCode(null);
            handleStartRoutine(r);
          }}
        />
      )}

      {wrapped && (
        <WrappedModal
          period={wrapped}
          onClose={() => {
            setWrapped(null);
            setWrappedRev((n) => n + 1);
          }}
        />
      )}

      <GymSheet open={gymOpen} onClose={() => setGymOpen(false)} onChanged={() => setGymName(storage.getCurrentGym()?.name)} />

      {planOpen && <WeekPlanModal routines={routines} onClose={() => setPlanOpen(false)} onChanged={() => setPlanRev((n) => n + 1)} />}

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
