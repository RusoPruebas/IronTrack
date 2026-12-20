import React, { useMemo, useState } from 'react';
import { CalendarDays, LineChart as LineIcon, BarChart3, Dumbbell, Trophy, Flame } from 'lucide-react';
import { CompletedWorkout } from '../../types/gym';
import { BarChart, LineChart, CHART, useWidth } from './Charts';
import {
  RANGE_OPTIONS,
  RangeKey,
  ExerciseMetric,
  rangeStart,
  inRange,
  weeklyVolume,
  exerciseSeries,
  exerciseContexts,
  contextLabel,
  trackedExercises,
  weeklySetsByMuscle,
  prTimeline,
  trainingCalendar,
  weeklyStreak,
  fmtNum,
  fmtCompact,
  fmtDate,
} from '../../utils/stats';

const RANGE_KEY = 'irontrack_progress_range';
const EXERCISE_KEY = 'irontrack_progress_exercise';

const Card: React.FC<{ icon: React.ReactNode; title: string; subtitle?: string; children: React.ReactNode }> = ({
  icon,
  title,
  subtitle,
  children,
}) => (
  <section className="p-4 sm:p-5 bg-neutral-900 rounded-2xl space-y-3">
    <div>
      <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
        {icon}
        {title}
      </h2>
      {subtitle && <p className="text-[11px] sm:text-xs text-neutral-400 mt-0.5">{subtitle}</p>}
    </div>
    {children}
  </section>
);

const Empty: React.FC<{ text: string }> = ({ text }) => (
  <p className="py-8 text-center text-xs text-neutral-500">{text}</p>
);

// ---------- Calendario de constancia ----------
const HEAT = ['#262626', '#78350f', '#b45309', '#d97706', '#f59e0b']; // de menos a más volumen

const ConsistencyCalendar: React.FC<{ history: CompletedWorkout[] }> = ({ history }) => {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<{ date: number; volume: number; sessions: number } | null>(null);
  const weeks = 16;
  const cols = useMemo(() => trainingCalendar(history, weeks), [history]);
  const volumes = cols.flat().filter((c) => c.volume > 0).map((c) => c.volume).sort((a, b) => a - b);
  const q = (p: number) => volumes[Math.min(volumes.length - 1, Math.floor(p * volumes.length))] || 0;
  const level = (v: number, sessions: number) => {
    if (sessions === 0) return 0;
    if (v <= q(0.25)) return 1;
    if (v <= q(0.5)) return 2;
    if (v <= q(0.75)) return 3;
    return 4;
  };
  const gap = 3;
  const labelW = 16;
  const cell = width > 0 ? Math.min(18, Math.floor((width - labelW - gap * (weeks - 1)) / weeks)) : 0;
  const dayLabels = ['L', '', 'X', '', 'V', '', 'D'];
  const trainedDays = cols.flat().filter((c) => c.sessions > 0).length;

  return (
    <div className="space-y-2">
      <div ref={ref} className="w-full">
        {cell > 0 && (
          <div className="flex" style={{ gap }}>
            <div className="flex flex-col" style={{ gap, width: labelW - gap }}>
              {dayLabels.map((d, i) => (
                <span key={i} className="text-[9px] leading-none text-neutral-500 flex items-center" style={{ height: cell }}>
                  {d}
                </span>
              ))}
            </div>
            {cols.map((col, ci) => (
              <div key={ci} className="flex flex-col" style={{ gap }}>
                {col.map((c) => (
                  <button
                    key={c.date}
                    type="button"
                    disabled={c.future}
                    onClick={() => setPicked(c)}
                    aria-label={`${fmtDate(c.date, { weekday: 'long', day: 'numeric', month: 'long' })}: ${
                      c.sessions > 0 ? `${fmtNum(c.volume)} kg` : 'sin entreno'
                    }`}
                    className="rounded-[4px] p-0"
                    style={{
                      width: cell,
                      height: cell,
                      background: c.future ? 'transparent' : HEAT[level(c.volume, c.sessions)],
                      outline: picked?.date === c.date ? '2px solid #e5e5e5' : undefined,
                      outlineOffset: 1,
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-400 min-h-[16px]">
        <span className="truncate">
          {picked
            ? `${fmtDate(picked.date, { weekday: 'short', day: 'numeric', month: 'short' })} · ${
                picked.sessions > 0 ? `${fmtNum(picked.volume)} kg` : 'descanso'
              }`
            : `${trainedDays} días entrenados en 16 semanas`}
        </span>
        <span className="flex items-center gap-1 shrink-0">
          Menos
          {HEAT.map((c) => (
            <span key={c} className="inline-block w-2.5 h-2.5 rounded-[3px]" style={{ background: c }} />
          ))}
          Más
        </span>
      </div>
    </div>
  );
};

// ---------- Vista principal ----------

export const ProgressCharts: React.FC<{ history: CompletedWorkout[] }> = ({ history }) => {
  const [range, setRange] = useState<RangeKey>(() => {
    try {
      return (localStorage.getItem(RANGE_KEY) as RangeKey) || '3m';
    } catch {
      return '3m';
    }
  });
  const exercises = useMemo(() => trackedExercises(history), [history]);
  const [exerciseId, setExerciseId] = useState<string>(() => {
    try {
      return localStorage.getItem(EXERCISE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [metric, setMetric] = useState<ExerciseMetric>('e1rm');

  const chosenExercise = exercises.find((e) => e.id === exerciseId) || exercises[0];
  const from = useMemo(() => rangeStart(range, history), [range, history]);
  const rangeHistory = useMemo(() => inRange(history, from), [history, from]);

  const weeks = useMemo(() => weeklyVolume(history, from), [history, from]);
  const contexts = useMemo(() => (chosenExercise ? exerciseContexts(history, chosenExercise.id) : []), [history, chosenExercise]);
  const [ctxPick, setCtxPick] = useState<{ ex: string; ctx: string | null } | null>(null);
  const activeCtx = contexts.length === 0 ? null : ctxPick && ctxPick.ex === chosenExercise?.id ? ctxPick.ctx : contexts[0];
  const series = useMemo(
    () => (chosenExercise ? exerciseSeries(history, chosenExercise.id, from, activeCtx) : []),
    [history, chosenExercise, from, activeCtx]
  );
  const muscles = useMemo(() => weeklySetsByMuscle(history, from), [history, from]);
  const prs = useMemo(() => prTimeline(history), [history]);
  const prsInRange = prs.filter((p) => p.date >= from);
  const streak = useMemo(() => weeklyStreak(history), [history]);

  const setRangeSaved = (r: RangeKey) => {
    setRange(r);
    try {
      localStorage.setItem(RANGE_KEY, r);
    } catch {
      /* ignorar */
    }
  };
  const setExerciseSaved = (id: string) => {
    setExerciseId(id);
    try {
      localStorage.setItem(EXERCISE_KEY, id);
    } catch {
      /* ignorar */
    }
  };

  if (history.length === 0) {
    return (
      <Card icon={<LineIcon className="w-4 h-4 text-amber-400" />} title="Gráficas de progreso">
        <Empty text="Cuando completes tu primer entreno aparecerán aquí tus gráficas." />
      </Card>
    );
  }

  const metricLabel: Record<ExerciseMetric, string> = {
    e1rm: '1RM estimado',
    maxWeight: 'Peso máximo',
    volume: 'Volumen de la sesión',
  };
  const values = series.map((p) => p[metric]);
  const first = values[0];
  const last = values[values.length - 1];
  const delta = series.length > 1 ? last - first : 0;
  const deltaPct = series.length > 1 && first > 0 ? (delta / first) * 100 : 0;

  const totalVolume = weeks.reduce((s, w) => s + w.volume, 0);
  const avgVolume = weeks.length ? totalVolume / weeks.length : 0;
  const avgSessions = weeks.length ? weeks.reduce((s, w) => s + w.sessions, 0) / weeks.length : 0;
  const muscleMax = Math.max(20, ...muscles.map((m) => m.perWeek));

  return (
    <div className="space-y-4">
      {/* Filtro de periodo: una sola fila para todas las gráficas */}
      <div className="flex items-center gap-1 p-1 bg-neutral-900 border border-neutral-800 rounded-2xl overflow-x-auto">
        {RANGE_OPTIONS.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setRangeSaved(r.id)}
            className={`flex-1 shrink-0 px-2.5 py-2 text-[11px] sm:text-xs font-bold rounded-xl whitespace-nowrap transition ${
              range === r.id ? 'bg-amber-400 text-neutral-950' : 'text-neutral-400'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Constancia */}
      <Card
        icon={<CalendarDays className="w-4 h-4 text-amber-400" />}
        title="Constancia"
        subtitle="Cada cuadro es un día; cuanto más intenso, más volumen levantaste."
      >
        <div className="grid grid-cols-3 gap-2">
          <div className="p-2.5 bg-neutral-950 border border-neutral-800 rounded-2xl">
            <p className="text-[10px] text-neutral-500 uppercase font-semibold">Racha</p>
            <p className="text-lg font-bold text-white tabular-nums leading-tight">
              {streak} <span className="text-[11px] font-medium text-neutral-400">sem</span>
            </p>
          </div>
          <div className="p-2.5 bg-neutral-950 border border-neutral-800 rounded-2xl">
            <p className="text-[10px] text-neutral-500 uppercase font-semibold">Entrenos/sem</p>
            <p className="text-lg font-bold text-white tabular-nums leading-tight">{fmtNum(avgSessions, 1)}</p>
          </div>
          <div className="p-2.5 bg-neutral-950 border border-neutral-800 rounded-2xl">
            <p className="text-[10px] text-neutral-500 uppercase font-semibold">Sesiones</p>
            <p className="text-lg font-bold text-white tabular-nums leading-tight">{rangeHistory.length}</p>
          </div>
        </div>
        <ConsistencyCalendar history={history} />
      </Card>

      {/* Evolución por ejercicio */}
      <Card
        icon={<LineIcon className="w-4 h-4 text-amber-400" />}
        title="Evolución por ejercicio"
        subtitle="Mejor serie de cada sesión. El 1RM estimado combina peso y repeticiones."
      >
        {exercises.length === 0 ? (
          <Empty text="Aún no hay ejercicios con peso registrados." />
        ) : (
          <>
            <select
              value={chosenExercise?.id}
              onChange={(e) => setExerciseSaved(e.target.value)}
              className="w-full h-10 bg-neutral-950 border border-neutral-700 focus:border-amber-400 rounded-xl px-3 text-sm font-semibold text-white outline-none"
              aria-label="Ejercicio"
            >
              {exercises.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.sessions})
                </option>
              ))}
            </select>

            {contexts.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1" aria-label="Polea o gimnasio">
                {[...contexts, null].map((k) => (
                  <button
                    key={k ?? 'all'}
                    onClick={() => setCtxPick({ ex: chosenExercise!.id, ctx: k })}
                    aria-pressed={activeCtx === k}
                    className={`shrink-0 h-8 px-3 rounded-full text-[13px] font-semibold ${activeCtx === k ? 'bg-white text-neutral-950' : 'bg-neutral-800 text-neutral-300'}`}
                  >
                    {k === null ? 'Todas mezcladas' : contextLabel(k)}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1 p-1 bg-neutral-950 border border-neutral-800 rounded-xl">
              {(Object.keys(metricLabel) as ExerciseMetric[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMetric(m)}
                  className={`flex-1 py-1.5 text-[11px] font-bold rounded-lg transition ${
                    metric === m ? 'bg-neutral-800 text-white' : 'text-neutral-500'
                  }`}
                >
                  {m === 'e1rm' ? '1RM est.' : m === 'maxWeight' ? 'Peso máx.' : 'Volumen'}
                </button>
              ))}
            </div>

            {series.length === 0 ? (
              <Empty text="No hiciste este ejercicio en este periodo. Prueba con un periodo más largo." />
            ) : (
              <>
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-neutral-400">{metricLabel[metric]} · última sesión</p>
                    <p className="text-3xl font-bold text-white tabular-nums leading-none mt-1">
                      {fmtNum(last, 1)} <span className="text-sm font-semibold text-neutral-400">kg</span>
                    </p>
                  </div>
                  {series.length > 1 && (
                    <div className="text-right">
                      <p
                        className={`text-sm font-bold tabular-nums ${
                          delta > 0 ? 'text-emerald-400' : delta < 0 ? 'text-rose-400' : 'text-neutral-400'
                        }`}
                      >
                        {delta > 0 ? '▲ +' : delta < 0 ? '▼ ' : ''}
                        {fmtNum(delta, 1)} kg
                      </p>
                      <p className="text-[11px] text-neutral-500 tabular-nums">
                        {deltaPct >= 0 ? '+' : ''}
                        {fmtNum(deltaPct, 1)}% en el periodo
                      </p>
                    </div>
                  )}
                </div>
                <LineChart
                  points={series.map((p) => ({
                    x: p.date,
                    y: p[metric],
                    tooltipTitle: fmtDate(p.date, { weekday: 'short', day: 'numeric', month: 'short' }),
                    tooltipLines: [
                      `${fmtNum(p[metric], 1)} kg`,
                      `Mejor serie: ${fmtNum(p.bestSet.weight, 1)} kg × ${p.bestSet.reps}`,
                    ],
                  }))}
                  formatTick={(v) => (v >= 1000 ? fmtCompact(v) : fmtNum(v, 1))}
                  formatX={(t) => fmtDate(t)}
                  endLabel={fmtNum(last, 1)}
                  ariaLabel={`${metricLabel[metric]} de ${chosenExercise?.name} por sesión`}
                />
                <details className="text-[11px] text-neutral-400">
                  <summary className="cursor-pointer select-none">Ver tabla</summary>
                  <table className="w-full mt-2 tabular-nums">
                    <thead>
                      <tr className="text-neutral-500 text-left">
                        <th className="font-semibold py-1">Fecha</th>
                        <th className="font-semibold py-1 text-right">Mejor serie</th>
                        <th className="font-semibold py-1 text-right">{metricLabel[metric]}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...series].reverse().map((p) => (
                        <tr key={p.date} className="border-t border-neutral-800 text-neutral-300">
                          <td className="py-1">{fmtDate(p.date)}</td>
                          <td className="py-1 text-right">
                            {fmtNum(p.bestSet.weight, 1)} × {p.bestSet.reps}
                          </td>
                          <td className="py-1 text-right font-semibold text-white">{fmtNum(p[metric], 1)} kg</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              </>
            )}
          </>
        )}
      </Card>

      {/* Volumen semanal */}
      <Card
        icon={<BarChart3 className="w-4 h-4 text-amber-400" />}
        title="Volumen por semana"
        subtitle="Kilos totales (peso × reps) de todas tus series, sin calentamientos."
      >
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[11px] text-neutral-400">Media semanal</p>
            <p className="text-2xl font-bold text-white tabular-nums leading-none mt-1">
              {fmtNum(avgVolume)} <span className="text-sm font-semibold text-neutral-400">kg</span>
            </p>
          </div>
          <p className="text-[11px] text-neutral-500 text-right tabular-nums">
            Total: {fmtNum(totalVolume)} kg
          </p>
        </div>
        <BarChart
          data={weeks.map((w) => ({
            key: String(w.weekStart),
            axisLabel: fmtDate(w.weekStart, { day: 'numeric', month: 'numeric' }),
            value: w.volume,
            tooltipTitle: `Semana del ${fmtDate(w.weekStart)}`,
            tooltipLines: [
              `${fmtNum(w.volume)} kg`,
              `${w.sessions} ${w.sessions === 1 ? 'entreno' : 'entrenos'} · ${w.sets} series`,
            ],
          }))}
          formatTick={(v) => fmtCompact(v)}
          ariaLabel="Volumen levantado por semana"
        />
        <details className="text-[11px] text-neutral-400">
          <summary className="cursor-pointer select-none">Ver tabla</summary>
          <table className="w-full mt-2 tabular-nums">
            <thead>
              <tr className="text-neutral-500 text-left">
                <th className="font-semibold py-1">Semana</th>
                <th className="font-semibold py-1 text-right">Entrenos</th>
                <th className="font-semibold py-1 text-right">Volumen</th>
              </tr>
            </thead>
            <tbody>
              {[...weeks].reverse().map((w) => (
                <tr key={w.weekStart} className="border-t border-neutral-800 text-neutral-300">
                  <td className="py-1">{fmtDate(w.weekStart)}</td>
                  <td className="py-1 text-right">{w.sessions}</td>
                  <td className="py-1 text-right font-semibold text-white">{fmtNum(w.volume)} kg</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </Card>

      {/* Series por músculo */}
      <Card
        icon={<Dumbbell className="w-4 h-4 text-amber-400" />}
        title="Series por semana y músculo"
        subtitle="Media en el periodo, contando el músculo principal de cada ejercicio. La zona gris marca 10–20 series semanales, el rango habitual para ganar músculo."
      >
        {muscles.every((m) => m.perWeek === 0) ? (
          <Empty text="Sin series en este periodo." />
        ) : (
          <div className="space-y-2">
            {muscles.filter((m) => m.perWeek > 0).map((m) => (
              <div key={m.muscle} className="grid grid-cols-[5.5rem_1fr_2.5rem] items-center gap-2">
                <span className="text-xs text-neutral-300 truncate">{m.label}</span>
                <div className="relative h-3.5 rounded-[3px] bg-neutral-950">
                  <div
                    className="absolute inset-y-0 rounded-[3px] bg-neutral-800"
                    style={{ left: `${(10 / muscleMax) * 100}%`, width: `${(10 / muscleMax) * 100}%` }}
                  />
                  {m.perWeek > 0 && (
                    <div
                      className="absolute inset-y-[3px] left-0 rounded-r-[4px]"
                      style={{ width: `${(m.perWeek / muscleMax) * 100}%`, background: CHART.mark }}
                    />
                  )}
                </div>
                <span className="text-xs font-bold text-white text-right tabular-nums">{fmtNum(m.perWeek, 1)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Récords */}
      <Card
        icon={<Trophy className="w-4 h-4 text-amber-400" />}
        title="Últimos récords"
        subtitle={`${prsInRange.length} ${prsInRange.length === 1 ? 'récord' : 'récords'} en este periodo`}
      >
        {prs.length === 0 ? (
          <Empty text="Aún no has batido ningún récord. ¡El primero está al caer!" />
        ) : (
          <ul className="divide-y divide-neutral-800">
            {prs.slice(0, 8).map((p, i) => (
              <li key={i} className="py-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{p.exerciseName}</p>
                  <p className="text-[11px] text-neutral-500">
                    {fmtDate(p.date)} · {p.kind === 'peso' ? 'Peso máximo' : '1RM estimado'}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-white tabular-nums flex items-center gap-1 justify-end">
                    <Flame className="w-3.5 h-3.5 text-amber-400" />
                    {fmtNum(p.value, 1)} kg
                  </p>
                  <p className="text-[11px] text-emerald-400 tabular-nums">
                    +{fmtNum(p.value - p.previous, 1)} kg · {fmtNum(p.set.weight, 1)}×{p.set.reps}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};
