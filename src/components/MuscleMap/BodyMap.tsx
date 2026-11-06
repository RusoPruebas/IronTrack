import React, { useMemo, useState } from 'react';
import { CompletedWorkout, MuscleGroup } from '../../types/gym';
import { BodyPeriod, muscleLoad, MUSCLE_LABELS } from '../../utils/stats';
import { BODY_COLORS, bodyViewSvg, LEVEL_LEGEND, levelForSets } from './bodyMapData';
import { haptics } from '../../utils/haptics';

interface Props {
  history: CompletedWorkout[];
}

const PERIODS: { id: BodyPeriod; label: string }[] = [
  { id: 'week', label: 'Esta semana' },
  { id: 'avg4', label: 'Media 4 sem' },
  { id: 'all', label: 'Todo' },
];

const TARGET_MIN = 10;
const TARGET_MAX = 20;
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

/** Mapa muscular semanal: cuerpo delante y detrás coloreado por series */
export const BodyMap: React.FC<Props> = ({ history }) => {
  const [period, setPeriod] = useState<BodyPeriod>('week');
  const [selected, setSelected] = useState<MuscleGroup | null>(null);
  const load = useMemo(() => muscleLoad(history, period), [history, period]);

  const levels = useMemo(() => {
    const out: Partial<Record<MuscleGroup, number>> = {};
    const max = Math.max(1, ...Object.values(load.sets).map((v) => v || 0));
    (Object.keys(MUSCLE_LABELS) as MuscleGroup[]).forEach((m) => {
      const v = load.sets[m] || 0;
      // En "Todo" el color es relativo (no hay objetivo semanal)
      out[m] = period === 'all' ? (v <= 0 ? 0 : Math.max(1, Math.ceil((v / max) * 4))) : levelForSets(v);
    });
    return out;
  }, [load, period]);

  const front = useMemo(() => bodyViewSvg('front', levels, { selected, width: 150, height: 318 }), [levels, selected]);
  const back = useMemo(() => bodyViewSvg('back', levels, { selected, width: 150, height: 318 }), [levels, selected]);

  const onTap = (e: React.MouseEvent) => {
    const el = (e.target as Element).closest('[data-muscle]');
    const m = el?.getAttribute('data-muscle') as MuscleGroup | null;
    if (!m) return;
    haptics.tap();
    setSelected((cur) => (cur === m ? null : m));
  };

  const missing = (Object.keys(MUSCLE_LABELS) as MuscleGroup[])
    .map((m) => ({ m, sets: load.sets[m] || 0 }))
    .filter((x) => x.sets < TARGET_MIN)
    .sort((a, b) => a.sets - b.sets)
    .slice(0, 4);

  const sel = selected ? { m: selected, sets: load.sets[selected] || 0, ex: load.exercises[selected] || [] } : null;
  const unit = period === 'avg4' ? 'series/sem' : 'series';

  return (
    <div className="space-y-3">
      <section className="bg-neutral-900 rounded-2xl p-4 space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[17px] font-semibold text-white">Músculos trabajados</h2>
          <span className="text-xs text-neutral-500">
            <span className="font-mono text-[15px] text-neutral-200">{load.totalSets}</span> {unit}
          </span>
        </div>

        <div role="tablist" aria-label="Periodo" className="grid grid-cols-3 gap-1.5">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              role="tab"
              aria-selected={period === p.id}
              onClick={() => setPeriod(p.id)}
              className={`h-8 rounded-[9px] text-[13px] ${
                period === p.id ? 'bg-neutral-100 text-neutral-950 font-semibold' : 'bg-neutral-800 text-neutral-400'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1 items-end" onClick={onTap}>
          <figure className="m-0 flex flex-col items-center gap-1">
            <div className="cursor-pointer" role="img" aria-label="Vista delantera del cuerpo" dangerouslySetInnerHTML={{ __html: front }} />
            <figcaption className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Delante</figcaption>
          </figure>
          <figure className="m-0 flex flex-col items-center gap-1">
            <div className="cursor-pointer" role="img" aria-label="Vista trasera del cuerpo" dangerouslySetInnerHTML={{ __html: back }} />
            <figcaption className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Detrás</figcaption>
          </figure>
        </div>

        <div className="flex items-center justify-center gap-2.5 text-[11px] text-neutral-400" aria-label="Leyenda">
          {period === 'all' ? (
            <>
              <span>Menos</span>
              {BODY_COLORS.levels.map((c) => (
                <span key={c} className="w-2.5 h-2.5 rounded-[3px]" style={{ background: c }} />
              ))}
              <span>Más</span>
            </>
          ) : (
            LEVEL_LEGEND.map((l, i) => (
              <span key={l} className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-[3px]" style={{ background: BODY_COLORS.levels[i] }} />
                {l}
              </span>
            ))
          )}
        </div>
        {!sel && <p className="text-center text-xs text-neutral-500">Toca un músculo para ver con qué lo has trabajado</p>}
      </section>

      {sel && (
        <section className="bg-neutral-900 rounded-2xl px-4 py-3.5 space-y-2 animate-pop">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[15px] font-semibold text-white">{MUSCLE_LABELS[sel.m]}</span>
            <span className="text-xs text-neutral-400">
              <span className="font-mono text-lg font-semibold" style={{ color: (levels[sel.m] || 0) >= 3 ? BODY_COLORS.levels[levels[sel.m] || 0] : '#FFC35C' }}>
                {fmt(sel.sets)}
              </span>{' '}
              {unit}
              {period !== 'all' && ` · objetivo ${TARGET_MIN}-${TARGET_MAX}`}
            </span>
          </div>
          {period !== 'all' && (
            <div className="h-1.5 rounded-full bg-neutral-800 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.min(100, (sel.sets / TARGET_MAX) * 100)}%`, background: BODY_COLORS.levels[Math.max(2, levels[sel.m] || 0)] }}
              />
            </div>
          )}
          <p className="text-xs text-neutral-400 leading-[18px]">
            {sel.ex.length
              ? sel.ex
                  .slice(0, 4)
                  .map((x) => `${x.name} (${fmt(x.sets)})`)
                  .join(' · ')
              : period === 'week'
              ? 'Aún no lo has trabajado esta semana.'
              : 'Sin series en este periodo.'}
          </p>
        </section>
      )}

      {!sel && period === 'week' && history.length > 0 && missing.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-baseline justify-between px-1">
            <h2 className="section-label">Te falta esta semana</h2>
            <span className="text-xs text-neutral-500">objetivo {TARGET_MIN}-{TARGET_MAX}</span>
          </div>
          <div className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
            {missing.map((x) => (
              <button
                key={x.m}
                onClick={() => setSelected(x.m)}
                className="w-full grid grid-cols-[6rem_minmax(0,1fr)_2.5rem] items-center gap-3 px-4 py-3 text-left"
              >
                <span className="text-[15px] font-medium text-white">{MUSCLE_LABELS[x.m]}</span>
                <span className="h-1.5 rounded-full bg-neutral-800 overflow-hidden">
                  <span className="block h-full bg-amber-400" style={{ width: `${(x.sets / TARGET_MIN) * 100}%` }} />
                </span>
                <span className={`text-right font-mono text-[17px] font-semibold ${x.sets === 0 ? 'text-[#F27A73]' : 'text-neutral-200'}`}>
                  {fmt(x.sets)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
