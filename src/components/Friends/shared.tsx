import React, { useRef, useState } from 'react';
import { MessageCircle, Send, Loader2, X, Trophy, Camera } from 'lucide-react';
import { friendsApi, FriendsError, PublicUser, REACTIONS, timeAgo, WorkoutSocial, WorkoutSummary } from '../../utils/friendsApi';
import { TIER_CONFIG } from '../../utils/ranks';
import { StrengthRankTier } from '../../types/gym';
import { fmtCompact, fmtNum } from '../../utils/stats';
import { photoToAvatar } from '../../utils/image';
import { haptics } from '../../utils/haptics';

// ---------- Avatar: foto o iniciales ----------

const AVATAR_COLORS = ['#2E5BBA', '#2F7A5C', '#8F5A2E', '#7A3E8F', '#5A4A2E', '#2E6F7A', '#8F2E4A', '#4A5A2E'];

type AvatarUser = Partial<Pick<PublicUser, 'display_name' | 'username' | 'photo' | 'id'>>;

export function initialsOf(name?: string | null): string {
  const parts = (name || '?').trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] || '?').slice(0, 2);
  return letters.toUpperCase();
}

function colorFor(key?: string | null): string {
  let h = 0;
  for (const c of key || '?') h = (h * 31 + c.charCodeAt(0)) | 0;
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
}

const SIZES = { xs: 26, sm: 32, md: 40, lg: 56, xl: 80 } as const;

export const Avatar: React.FC<{ user: AvatarUser; size?: keyof typeof SIZES; ring?: boolean }> = ({ user, size = 'md', ring }) => {
  const px = SIZES[size];
  const style: React.CSSProperties = {
    width: px,
    height: px,
    fontSize: Math.round(px * 0.36),
    boxShadow: ring ? '0 0 0 2px #F5A524' : undefined,
  };
  if (user.photo) {
    return <img src={user.photo} alt="" className="shrink-0 rounded-full object-cover bg-neutral-800" style={style} />;
  }
  return (
    <span
      aria-hidden="true"
      className="shrink-0 rounded-full flex items-center justify-center font-bold text-white select-none"
      style={{ ...style, background: colorFor(user.username || user.id || user.display_name) }}
    >
      {initialsOf(user.display_name || user.username)}
    </span>
  );
};

/** Elegir foto de perfil o quitarla (vuelven las iniciales) */
export const PhotoPicker: React.FC<{
  user: AvatarUser;
  onChange: (photo: string) => void | Promise<void>;
  busy?: boolean;
}> = ({ user, onChange, busy }) => {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-4">
      <Avatar user={user} size="lg" />
      <div className="flex flex-col gap-1.5">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy}
            className="h-9 px-3.5 rounded-xl bg-neutral-800 text-neutral-100 text-[13px] font-semibold flex items-center gap-1.5"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
            {user.photo ? 'Cambiar foto' : 'Poner foto'}
          </button>
          {user.photo && (
            <button
              type="button"
              onClick={() => onChange('')}
              disabled={busy}
              className="h-9 px-3 rounded-xl text-neutral-400 text-[13px]"
            >
              Quitar
            </button>
          )}
        </div>
        <span className="text-[11px] text-neutral-500">Si no pones foto, se ven tus iniciales.</span>
        {error && <span className="text-[11px] text-[#F27A73]">{error}</span>}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setError(null);
          try {
            await onChange(await photoToAvatar(f));
          } catch {
            setError('No se ha podido usar esa foto.');
          }
        }}
      />
    </div>
  );
};

// ---------- Rango ----------

export const TIER_TEXT: Record<StrengthRankTier, string> = {
  principiante: '#A1A1AA',
  intermedio: '#8FB4FF',
  avanzado: '#F5A524',
  elite: '#B8A4F5',
  titan: '#F27A73',
};

export const tierShort = (t: StrengthRankTier) => TIER_CONFIG[t].name.split(' ')[0];

export const OverallChip: React.FC<{ user: Pick<PublicUser, 'summary'> }> = ({ user }) => {
  const o = user.summary?.overall;
  if (!o) return <span className="text-xs text-neutral-500">Sin rango aún</span>;
  return (
    <span className="text-xs font-semibold" style={{ color: TIER_TEXT[o.tier] }}>
      {tierShort(o.tier)} {o.score.toFixed(1).replace('.', ',')}
    </span>
  );
};

// ---------- Reacciones con iconos propios ----------

export const ReactionIcon: React.FC<{ emoji: string; size?: number }> = ({ emoji, size = 16 }) => {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  if (emoji === '🔥') return <svg {...common}><path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.3 1.6 1.2 2.5 2 2.5 0-3 .5-5.5 1-8z" /></svg>;
  if (emoji === '💪') return <svg {...common}><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11" /></svg>;
  return <svg {...common}><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4.5a2.5 2.5 0 0 0 2.6 3.5M17 6h2.5a2.5 2.5 0 0 1-2.6 3.5" /></svg>;
};

const REACTION_LABEL: Record<string, string> = { '🔥': 'fuego', '💪': 'fuerza', '🏆': 'trofeo' };

// ---------- Tarjeta de entreno en la actividad ----------

export const FeedCard: React.FC<{ w: WorkoutSummary; showUser?: boolean; ownerId?: string; meId?: string }> = ({
  w,
  showUser = true,
  ownerId,
  meId,
}) => {
  const extra = w.exercises.length - 3;
  const owner = ownerId || w.user?.id;
  const vol = Number(w.volume_kg);
  return (
    <article className="bg-neutral-900 rounded-[20px] p-4 space-y-3.5">
      <header className="flex items-center gap-3">
        {showUser && w.user && <Avatar user={w.user} />}
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-white truncate">{showUser && w.user ? w.user.display_name : w.title}</p>
          <p className="text-xs text-neutral-400 truncate">
            {showUser ? `${w.title} · ` : ''}
            {timeAgo(w.ended_at)}
          </p>
        </div>
      </header>

      <div className="grid grid-cols-3 gap-2">
        <div className="flex flex-col">
          <span className="font-mono text-2xl leading-[26px] font-bold">{w.duration_min} min</span>
          <span className="text-[11px] text-neutral-500">Duración</span>
        </div>
        <div className="flex flex-col">
          <span className="font-mono text-2xl leading-[26px] font-bold">{vol < 100000 ? fmtNum(vol) : fmtCompact(vol)} kg</span>
          <span className="text-[11px] text-neutral-500">Volumen</span>
        </div>
        <div className="flex flex-col">
          <span className="font-mono text-2xl leading-[26px] font-bold">{w.sets}</span>
          <span className="text-[11px] text-neutral-500">Series</span>
        </div>
      </div>

      {w.prs.length > 0 && (
        <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl bg-amber-950">
          <Trophy className="w-[18px] h-[18px] text-amber-400 shrink-0 mt-px" />
          <span className="text-[13px] text-[#E8E1D0] min-w-0">
            {w.prs.length === 1 ? 'Récord en ' : `${w.prs.length} récords: `}
            <b className="text-white">
              {w.prs
                .slice(0, 2)
                .map((p) => `${p.name.toLowerCase()} ${p.value}`)
                .join(' · ')}
            </b>
          </span>
        </div>
      )}

      {w.exercises.length > 0 && (
        <div className="space-y-1.5 text-[13px]">
          {w.exercises.slice(0, 3).map((e, i) => (
            <div key={i} className="flex justify-between gap-3">
              <span className="text-neutral-300 truncate">
                {e.sets} × {e.name}
              </span>
              <span className="text-neutral-500 tnum shrink-0">{e.best}</span>
            </div>
          ))}
          {extra > 0 && <p className="text-xs text-neutral-500">y {extra} más</p>}
        </div>
      )}

      {owner && <SocialBar ownerId={owner} workoutId={w.workout_id} initial={w} meId={meId} />}
    </article>
  );
};

export const ErrorBox: React.FC<{ msg: string | null }> = ({ msg }) =>
  msg ? <div className="p-3 rounded-xl bg-[#2A1314] text-[#F5A3A0] text-[13px]">{msg}</div> : null;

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
    haptics.tap();
    const mine = social.my_reactions || [];
    const on = !mine.includes(emoji);
    const counts = { ...(social.reactions || {}) };
    counts[emoji] = Math.max(0, (counts[emoji] || 0) + (on ? 1 : -1));
    if (!counts[emoji]) delete counts[emoji];
    setSocial({ ...social, reactions: counts, my_reactions: on ? [...mine, emoji] : mine.filter((e) => e !== emoji) });
    run(`r${emoji}`, () => friendsApi.react(ownerId, workoutId, emoji));
  };

  const comments = social.comments || [];
  const last = comments[comments.length - 1];

  return (
    <div className="pt-3 border-t border-neutral-800 space-y-2.5">
      <div className="flex items-center gap-1.5">
        {REACTIONS.map((e) => {
          const n = social.reactions?.[e] || 0;
          const mine = social.my_reactions?.includes(e);
          return (
            <button
              key={e}
              onClick={() => react(e)}
              aria-pressed={!!mine}
              aria-label={`Reaccionar con ${REACTION_LABEL[e]}${n ? `, ${n}` : ''}`}
              className={`h-9 rounded-[10px] flex items-center justify-center gap-1.5 text-[13px] font-semibold border transition ${
                n > 0 ? 'px-3' : 'w-9'
              } ${mine ? 'bg-amber-950 border-amber-800 text-amber-400' : 'border-neutral-700 text-neutral-300'}`}
            >
              <ReactionIcon emoji={e} />
              {n > 0 && n}
            </button>
          );
        })}
        <button
          onClick={() => setOpen((v) => !v)}
          className="ml-auto h-9 px-3 rounded-[10px] text-[13px] text-neutral-400 flex items-center gap-1.5"
        >
          <MessageCircle className="w-4 h-4" />
          {comments.length > 0 ? `${comments.length} comentario${comments.length > 1 ? 's' : ''}` : 'Comentar'}
        </button>
      </div>

      {!open && last && (
        <button onClick={() => setOpen(true)} className="block w-full text-left text-[13px] text-neutral-300 truncate">
          <b className="text-white font-semibold">{last.user.display_name}</b> {last.body}
        </button>
      )}

      {open && (
        <div className="space-y-2.5">
          {comments.map((c) => (
            <div key={c.id} className="flex items-start gap-2.5 text-[13px]">
              <Avatar user={c.user} size="xs" />
              <p className="min-w-0 flex-1 text-neutral-300 break-words">
                <b className="text-white font-semibold">{c.user.display_name}</b> {c.body}
                <span className="block text-[11px] text-neutral-500">{timeAgo(c.created_at)}</span>
              </p>
              {(isOwner || c.user.id === me) && (
                <button
                  onClick={() => run(`h${c.id}`, () => friendsApi.hideComment(c.id))}
                  className="p-1 text-neutral-500"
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
            className="flex gap-2"
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 200))}
              placeholder="Escribe un comentario…"
              aria-label="Escribe un comentario"
              className="flex-1 min-w-0 h-10 bg-neutral-950 border border-neutral-700 focus:border-amber-400 rounded-xl px-3 text-[13px] text-white placeholder-neutral-500 outline-none"
            />
            <button
              type="submit"
              disabled={!text.trim() || busy === 'c'}
              className="w-10 h-10 rounded-xl bg-amber-400 text-neutral-950 flex items-center justify-center disabled:opacity-40"
              aria-label="Enviar comentario"
            >
              {busy === 'c' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </form>
        </div>
      )}
      {error && <p className="text-xs text-[#F27A73]">{error}</p>}
    </div>
  );
};
