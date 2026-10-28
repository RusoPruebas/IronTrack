import React, { useState } from 'react';
import { Clock, Dumbbell, Layers, Trophy, MessageCircle, Send, Loader2, X } from 'lucide-react';
import { friendsApi, FriendsError, PublicUser, REACTIONS, timeAgo, WorkoutSocial, WorkoutSummary } from '../../utils/friendsApi';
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

export const FeedCard: React.FC<{ w: WorkoutSummary; showUser?: boolean; ownerId?: string; meId?: string }> = ({
  w,
  showUser = true,
  ownerId,
  meId,
}) => {
  const extra = w.exercises.length - 4;
  const owner = ownerId || w.user?.id;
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
      {owner && <SocialBar ownerId={owner} workoutId={w.workout_id} initial={w} meId={meId} />}
    </div>
  );
};

export const ErrorBox: React.FC<{ msg: string | null }> = ({ msg }) =>
  msg ? (
    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">{msg}</div>
  ) : null;

/** Reacciones y comentarios de un entreno */
const SocialBar: React.FC<{ ownerId: string; workoutId: string; initial: WorkoutSocial; meId?: string }> = ({
  ownerId,
  workoutId,
  initial,
  meId,
}) => {
  const [social, setSocial] = useState<WorkoutSocial>({
    reactions: initial.reactions || {},
    my_reactions: initial.my_reactions || [],
    comments: initial.comments || [],
  });
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const me = meId || friendsApi.getMe()?.id;
  const isOwner = me === ownerId;

  const run = async (key: string, fn: () => Promise<WorkoutSocial>) => {
    setBusy(key);
    setError(null);
    try {
      setSocial(await fn());
    } catch (e) {
      setError(e instanceof FriendsError ? e.message : 'No se ha podido enviar.');
    } finally {
      setBusy(null);
    }
  };

  const react = (emoji: string) => {
    // Respuesta inmediata en pantalla; luego se confirma con el servidor
    const mine = social.my_reactions || [];
    const on = !mine.includes(emoji);
    const counts = { ...(social.reactions || {}) };
    counts[emoji] = Math.max(0, (counts[emoji] || 0) + (on ? 1 : -1));
    if (!counts[emoji]) delete counts[emoji];
    setSocial({ ...social, reactions: counts, my_reactions: on ? [...mine, emoji] : mine.filter((e) => e !== emoji) });
    run(`r${emoji}`, () => friendsApi.react(ownerId, workoutId, emoji));
  };

  const comments = social.comments || [];

  return (
    <div className="pt-1 border-t border-neutral-800/80 space-y-2">
      <div className="flex items-center gap-1 flex-wrap pt-1.5">
        {REACTIONS.map((e) => {
          const n = social.reactions?.[e] || 0;
          const mine = social.my_reactions?.includes(e);
          return (
            <button
              key={e}
              onClick={() => react(e)}
              className={`h-8 px-2 rounded-xl text-sm flex items-center gap-1 border transition ${
                mine ? 'bg-amber-400/15 border-amber-400/50' : 'bg-neutral-950/60 border-neutral-800'
              }`}
              aria-label={`Reaccionar con ${e}`}
            >
              <span>{e}</span>
              {n > 0 && <span className="text-[11px] font-bold text-neutral-300">{n}</span>}
            </button>
          );
        })}
        <button
          onClick={() => setOpen((v) => !v)}
          className="ml-auto h-8 px-2.5 rounded-xl text-[11px] font-semibold text-neutral-400 flex items-center gap-1 bg-neutral-950/60 border border-neutral-800"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          {comments.length > 0 ? comments.length : 'Comentar'}
        </button>
      </div>

      {open && (
        <div className="space-y-2">
          {comments.map((c) => (
            <div key={c.id} className="flex items-start gap-2 text-xs">
              <span className="text-base leading-none">{c.user.avatar}</span>
              <p className="min-w-0 flex-1 text-neutral-300 break-words">
                <b className="text-white">{c.user.display_name}</b> {c.body}
                <span className="block text-[10px] text-neutral-500">{timeAgo(c.created_at)}</span>
              </p>
              {(isOwner || c.user.id === me) && (
                <button
                  onClick={() => run(`h${c.id}`, () => friendsApi.hideComment(c.id))}
                  className="p-1 text-neutral-600 hover:text-rose-300"
                  aria-label="Borrar comentario"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const body = text.trim();
              if (!body) return;
              setText('');
              run('c', () => friendsApi.comment(ownerId, workoutId, body));
            }}
            className="flex gap-1.5"
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 200))}
              placeholder="Escribe un comentario…"
              className="flex-1 min-w-0 bg-neutral-950 border border-neutral-800 focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white placeholder-neutral-600 outline-none"
            />
            <button
              type="submit"
              disabled={!text.trim() || busy === 'c'}
              className="px-3 rounded-xl bg-amber-400 text-neutral-950 disabled:opacity-40"
              aria-label="Enviar comentario"
            >
              {busy === 'c' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </form>
        </div>
      )}
      {error && <p className="text-[11px] text-rose-300">{error}</p>}
    </div>
  );
};
