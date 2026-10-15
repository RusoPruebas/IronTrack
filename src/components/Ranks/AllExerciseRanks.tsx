import React, { useMemo, useState } from 'react';
import { ListOrdered } from 'lucide-react';
import { ExerciseRank, KIND_LABEL, rankValueText } from '../../utils/exerciseRanks';
import { TIER_CONFIG } from '../../utils/ranks';
import { MUSCLE_LABELS } from '../../utils/stats';

type Filter = 'todos' | 'rango' | 'otros';

export const KindChip: React.FC<{ kind: ExerciseRank['kind'] }> = ({ kind }) => {
  if (kind === 'real') return null;
  const cls =
    kind === 'estimado'
      ? 'text-sky-300 bg-sky-400/10 border-sky-400/30'
      : kind === 'reps'
      ? 'text-emerald-300 bg-emerald-400/10 border-emerald-400/30'
      : 'text-neutral-400 bg-neutral-800 border-neutral-700';
  return (
    <span className={`shrink-0 text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-md border ${cls}`}>
      {KIND_LABEL[kind]}
    </span>
  );
};

export const TierBadge: React.FC<{ rank: Pick<ExerciseRank, 'tier'>; small?: boolean }> = ({ rank, small }) => {
  if (!rank.tier) return null;
  const cfg = TIER_CONFIG[rank.tier];
  return (
    <span className={`inline-flex items-center gap-1 font-bold ${cfg.textColor} ${small ? 'text-[11px]' : 'text-xs'}`}>
      <span>{cfg.badge}</span>
      <span>{cfg.name.split(' ')[0]}</span>
    </span>
  );
};

export const AllExerciseRanks: React.FC<{ ranks: ExerciseRank[] }> = ({ ranks }) => {
  const [filter, setFilter] = useState<Filter>('todos');
  const [showAll, setShowAll] = useState(false);

  const list = useMemo(
    () =>
      ranks.filter((r) =>
        filter === 'todos' ? true : filter === 'rango' ? r.tier !== undefined : r.tier === undefined
      ),
    [ranks, filter]
  );
  const visible = showAll ? list : list.slice(0, 12);

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
          <ListOrdered className="w-5 h-5 text-amber-400" />
          <span>Todos tus ejercicios</span>
        </h2>
        <p className="text-xs text-neutral-400 mt-0.5">
          Con tu mejor serie. <span className="text-sky-300">Estimado</span> = rango aproximado a partir de los básicos.
          En máquinas y poleas solo se muestran los kg, porque cada máquina pesa distinto.
        </p>
      </div>

      <div className="flex gap-2">
        {(
          [
            ['todos', `Todos (${ranks.length})`],
            ['rango', 'Con rango'],
            ['otros', 'Máquinas y resto'],
          ] as [Filter, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap ${
              filter === id ? 'bg-white text-neutral-950 font-bold' : 'bg-neutral-900 text-neutral-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="p-5 bg-neutral-900 border border-neutral-800 rounded-2xl text-center text-xs text-neutral-400">
          Aún no hay series con peso registradas. Termina un entreno y aparecerán aquí.
        </div>
      ) : (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl divide-y divide-neutral-800/80">
          {visible.map((r) => (
            <div key={r.id} className="p-3 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{r.name}</p>
                    <KindChip kind={r.kind} />
                  </div>
                  <p className="text-[11px] text-neutral-500">
                    {MUSCLE_LABELS[r.category] || r.category} · mejor serie{' '}
                    {r.best.weight > 0 ? `${r.best.weight} kg × ${r.best.reps}` : `${r.best.reps} reps`}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  {r.tier ? <TierBadge rank={r} /> : null}
                  <p className="text-[11px] font-mono text-neutral-300">{rankValueText(r)}</p>
                </div>
              </div>
              {r.tier && (
                <div className="flex items-center gap-2">
                  <div className="h-1.5 flex-1 rounded-full bg-neutral-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-400"
                      style={{ width: `${Math.max(3, r.progress ?? 0)}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-neutral-500 shrink-0">
                    {r.nextTier ? `${r.toNext} → ${TIER_CONFIG[r.nextTier].name.split(' ')[0]}` : 'Máximo'}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {list.length > 12 && (
        <button
          onClick={() => setShowAll((v) => !v)}
          className="w-full py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-bold text-neutral-300"
        >
          {showAll ? 'Ver menos' : `Ver los ${list.length}`}
        </button>
      )}
    </div>
  );
};
