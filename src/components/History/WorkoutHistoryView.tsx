import React, { useState } from 'react';
import { Trophy, Trash2, StickyNote, Play, Clock } from 'lucide-react';
import { EmptyState, Sheet } from '../ui/Sheet';
import { CompletedWorkout, ActiveWorkout, WorkoutExercise } from '../../types/gym';
import { storage } from '../../utils/storage';

interface WorkoutHistoryViewProps {
  onStartWorkout: (workout: ActiveWorkout) => void;
}

export const WorkoutHistoryView: React.FC<WorkoutHistoryViewProps> = ({ onStartWorkout }) => {
  const [history, setHistory] = useState<CompletedWorkout[]>(() => storage.getWorkoutHistory());
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);

  const handleDelete = (id: string) => {
    storage.deleteWorkoutFromHistory(id);
    setHistory(storage.getWorkoutHistory());
    setConfirmDel(false);
    setOpenId(null);
  };

  const handleRepeatWorkout = (workout: CompletedWorkout) => {

    const activeExercises: WorkoutExercise[] = workout.exercises.map((we) => {
      const sets = we.sets.map((s, idx) => ({
        id: `s_${Date.now()}_${idx + 1}`,
        type: s.type,
        weight: s.weight,
        reps: s.reps,
        completed: false,
        previousWeight: s.weight,
        previousReps: s.reps,
      }));

      return {
        id: `we_${Date.now()}_${we.exerciseId}`,
        exerciseId: we.exerciseId,
        exercise: we.exercise,
        sets,
        notes: '',
        lastNote: we.notes?.trim() && we.notes.trim() !== we.routineNotes?.trim() ? we.notes.trim() : undefined,
        routineNotes: we.routineNotes,
        supersetId: we.supersetId,
        restSeconds: we.restSeconds ?? 90,
        repsMin: we.repsMin,
        repsMax: we.repsMax,
        cableId: we.cableId,
      };
    });

    const newActive: ActiveWorkout = {
      id: `workout_${Date.now()}`,
      title: workout.title,
      startTime: Date.now(),
      exercises: activeExercises,
    };

    storage.saveActiveWorkout(newActive);
    onStartWorkout(newActive);
  };

  // Agrupar por semana (lunes)
  const weekStart = (t: number) => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.getTime();
  };
  const thisWeek = weekStart(Date.now());
  const groups: { key: number; items: CompletedWorkout[] }[] = [];
  history.forEach((w) => {
    const k = weekStart(w.endTime);
    const g = groups.find((x) => x.key === k);
    if (g) g.items.push(w);
    else groups.push({ key: k, items: [w] });
  });
  const weekLabel = (k: number) => {
    if (k === thisWeek) return 'Esta semana';
    if (k === thisWeek - 7 * 86400000) return 'Semana pasada';
    const end = new Date(k + 6 * 86400000);
    const st = new Date(k);
    const f = (d: Date) => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
    return `${f(st)} – ${f(end)}`;
  };
  const fmtVol = (v: number) => (v >= 10000 ? `${(v / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} t` : `${v.toLocaleString('es-ES')} kg`);
  const open = history.find((w) => w.id === openId);

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div className="pt-1">
        <h1 className="screen-title">Historial</h1>
        {history.length > 0 && <p className="text-[13px] text-neutral-500 mt-0.5">{history.length} entrenos guardados</p>}
      </div>

      {history.length === 0 ? (
        <EmptyState
          icon={<Clock className="w-6 h-6" />}
          title="Aún no hay entrenos"
          text="Cuando termines tu primer entreno aparecerá aquí con sus series y récords."
        />
      ) : (
        groups.map((g) => {
          const vol = g.items.reduce((n, w) => n + w.totalVolumeKg, 0);
          return (
            <section key={g.key} className="space-y-2">
              <div className="flex items-baseline justify-between px-1">
                <h2 className="section-label">{weekLabel(g.key)}</h2>
                <span className="text-xs text-neutral-500">
                  <span className="font-mono text-neutral-300">{g.items.length}</span> {g.items.length === 1 ? 'entreno' : 'entrenos'} ·{' '}
                  <span className="font-mono text-neutral-300">{fmtVol(vol)}</span>
                </span>
              </div>
              <div className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
                {g.items.map((w) => {
                  const d = new Date(w.endTime);
                  const prs = w.personalRecords?.length || 0;
                  return (
                    <button
                      key={w.id}
                      onClick={() => setOpenId(w.id)}
                      className="w-full flex items-center gap-3.5 px-4 py-3.5 text-left active:bg-neutral-800/60"
                    >
                      <span className="w-11 shrink-0 text-center">
                        <span className="block text-[11px] font-semibold uppercase text-neutral-500">
                          {d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')}
                        </span>
                        <span className="block font-mono text-[22px] leading-6 font-bold text-white">{d.getDate()}</span>
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[15px] font-semibold text-white truncate">{w.title}</span>
                        <span className="block text-[13px] text-neutral-500 truncate">
                          {Math.floor(w.durationSeconds / 60)} min · {fmtVol(w.totalVolumeKg)} · {w.totalSets} series
                        </span>
                      </span>
                      {prs > 0 && (
                        <span className="shrink-0 h-6 px-2 rounded-md bg-amber-950 text-amber-400 text-xs font-semibold flex items-center gap-1">
                          <Trophy className="w-3.5 h-3.5" />
                          {prs}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })
      )}

      <Sheet
        open={!!open}
        onClose={() => {
          setOpenId(null);
          setConfirmDel(false);
        }}
        title={open?.title}
        subtitle={
          open
            ? `${new Date(open.endTime).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })} · ${Math.floor(
                open.durationSeconds / 60
              )} min`
            : undefined
        }
      >
        {open && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {[
                [fmtVol(open.totalVolumeKg), 'volumen'],
                [String(open.totalSets), 'series'],
                [String(open.personalRecords?.length || 0), 'récords'],
              ].map(([v, l]) => (
                <div key={l} className="bg-neutral-800/60 rounded-xl px-3 py-2.5">
                  <p className="font-mono text-xl font-bold text-white">{v}</p>
                  <p className="text-xs text-neutral-500">{l}</p>
                </div>
              ))}
            </div>
            {open.notes && <p className="text-sm italic text-neutral-400">“{open.notes}”</p>}
            {(open.personalRecords?.length || 0) > 0 && (
              <div className="space-y-1">
                {open.personalRecords.map((pr, i) => (
                  <p key={i} className="text-[13px] text-amber-300 flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{pr.exerciseName}</span>
                    <span className="font-mono ml-auto shrink-0">{pr.value}</span>
                  </p>
                ))}
              </div>
            )}
            <div className="bg-neutral-800/60 rounded-2xl divide-y divide-neutral-800">
              {open.exercises
                .filter((we) => we.sets.some((s) => s.completed))
                .map((we) => (
                  <div key={we.id} className="px-4 py-3 space-y-1">
                    <p className="text-[15px] font-medium text-white">{we.exercise.name}</p>
                    <p className="font-mono text-[15px] text-neutral-400 leading-6">
                      {we.sets
                        .filter((s) => s.completed)
                        .map((s) => `${s.weight}×${s.reps}`)
                        .join('   ')}
                    </p>
                    {we.notes?.trim() && (
                      <p className="flex gap-1.5 text-[13px] leading-[19px] text-[#E8C47A]">
                        <StickyNote className="w-3.5 h-3.5 shrink-0 mt-[3px]" />
                        <i>{we.notes.trim()}</i>
                      </p>
                    )}
                  </div>
                ))}
            </div>
            {confirmDel ? (
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setConfirmDel(false)} className="h-12 rounded-xl bg-neutral-800 text-white text-sm font-semibold">
                  Cancelar
                </button>
                <button onClick={() => handleDelete(open.id)} className="h-12 rounded-xl bg-[#E5484D] text-white text-sm font-bold">
                  Sí, borrar
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <button
                  onClick={() => {
                    setOpenId(null);
                    handleRepeatWorkout(open);
                  }}
                  className="h-12 rounded-xl bg-amber-400 text-neutral-950 text-[15px] font-bold flex items-center justify-center gap-2"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Repetir entreno
                </button>
                <button
                  onClick={() => setConfirmDel(true)}
                  aria-label="Borrar entreno"
                  className="w-12 h-12 rounded-xl bg-[#3A1416] text-[#F27A73] flex items-center justify-center"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
};
