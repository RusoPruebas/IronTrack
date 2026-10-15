import React from 'react';
import { Clock, Dumbbell, Layers, Trophy } from 'lucide-react';
import { PublicUser, timeAgo, WorkoutSummary } from '../../utils/friendsApi';
import { TIER_CONFIG } from '../../utils/ranks';
import { fmtCompact, fmtNum } from '../../utils/stats';

export const AVATARS = ['💪', '🦍', '🦁', '⚡', '🥋', '🏆', '🔥', '🥊', '🐺', '🦾', '🦅', '🐻', '🐂', '🦈', '👑', '😎'];

export const Avatar: React.FC<{ user: Pick<PublicUser, 'avatar'>; size?: 'sm' | 'md' | 'lg' }> = ({ user, size = 'md' }) => {
  const cls = size === 'lg' ? 'w-14 h-14 text-3xl rounded-2xl' : size === 'sm' ? 'w-8 h-8 text-lg rounded-xl' : 'w-11 h-11 text-2xl rounded-2xl';
  return (
    <div className={`${cls} shrink-0 bg-neutral-800 border border-neutral-700 flex items-center justify-center`}>
      {user.avatar || '💪'}
    </div>
  );
};

export const OverallChip: React.FC<{ user: Pick<PublicUser, 'summary'> }> = ({ user }) => {
  const o = user.summary?.overall;
  if (!o) return <span className="text-[11px] text-neutral-500">Sin rango aún</span>;
  const cfg = TIER_CONFIG[o.tier];
  return (
    <span className={`text-[11px] font-bold ${cfg.textColor}`}>
      {cfg.badge} {cfg.name.split(' ')[0]} · {o.score.toFixed(1).replace('.', ',')}
    </span>
  );
};

export const AvatarPicker: React.FC<{ value: string; onChange: (a: string) => void }> = ({ value, onChange }) => (
  <div className="flex flex-wrap gap-1.5">
    {AVATARS.map((a) => (
      <button
        key={a}
        type="button"
        onClick={() => onChange(a)}
        className={`w-10 h-10 rounded-xl text-xl flex items-center justify-center border transition ${
          value === a ? 'bg-amber-400/20 border-amber-400' : 'bg-neutral-900 border-neutral-800'
        }`}
      >
        {a}
      </button>
    ))}
  </div>
);

export const FeedCard: React.FC<{ w: WorkoutSummary; showUser?: boolean }> = ({ w, showUser = true }) => {
  const extra = w.exercises.length - 4;
  return (
    <div className="p-3.5 bg-neutral-900 border border-neutral-800 rounded-2xl space-y-2.5">
      <div className="flex items-center gap-2.5">
        {showUser && w.user && <Avatar user={w.user} size="sm" />}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white truncate">
            {showUser && w.user ? `${w.user.display_name} · ` : ''}
            <span className={showUser ? 'font-semibold text-neutral-300' : ''}>{w.title}</span>
          </p>
          <p className="text-[11px] text-neutral-500">{timeAgo(w.ended_at)}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-neutral-400">
        <span className="flex items-center gap-1">
          <Clock className="w-3.5 h-3.5" />
          {w.duration_min} min
        </span>
        <span className="flex items-center gap-1">
          <Dumbbell className="w-3.5 h-3.5" />
          {Number(w.volume_kg) < 100000 ? fmtNum(Number(w.volume_kg)) : fmtCompact(Number(w.volume_kg))} kg
        </span>
        <span className="flex items-center gap-1">
          <Layers className="w-3.5 h-3.5" />
          {w.sets} series
        </span>
      </div>
      {w.prs.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {w.prs.slice(0, 4).map((p, i) => (
            <span
              key={i}
              className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center gap-1 max-w-full"
            >
              <Trophy className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {p.name}: {p.value}
              </span>
            </span>
          ))}
        </div>
      )}
      {w.exercises.length > 0 && (
        <div className="space-y-0.5">
          {w.exercises.slice(0, 4).map((e, i) => (
            <div key={i} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-neutral-300 truncate">
                {e.sets}× {e.name}
              </span>
              <span className="text-neutral-500 font-mono shrink-0">{e.best}</span>
            </div>
          ))}
          {extra > 0 && <p className="text-[11px] text-neutral-500">y {extra} más</p>}
        </div>
      )}
    </div>
  );
};

export const ErrorBox: React.FC<{ msg: string | null }> = ({ msg }) =>
  msg ? (
    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">{msg}</div>
  ) : null;
