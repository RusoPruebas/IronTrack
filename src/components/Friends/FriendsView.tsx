import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Copy, Check, Loader2, RefreshCw, Swords, UserPlus, Cloud, Users, Activity, Trophy } from 'lucide-react';
import { CompetitionView } from '../Competition/CompetitionView';
import { competitionService } from '../../utils/competitionService';
import {
  buildPublicStats,
  DuelInvite,
  friendsApi,
  FriendsError,
  Me,
  PublicUser,
  timeAgo,
  weekWorkoutsOf,
  WorkoutSummary,
} from '../../utils/friendsApi';
import { LIFT_BENCHMARKS, TIER_CONFIG } from '../../utils/ranks';
import { AuthPanel } from './AuthPanel';
import { FriendProfileModal } from './FriendProfileModal';
import { markInboxSeen, refreshOverview, unseenInbox, useMe, useOverview } from './friendsStore';
import { Avatar, ErrorBox, FeedCard, OverallChip } from './shared';

interface Props {
  onOpenAccount: () => void;
  onDataChanged: () => void;
  startInDuel?: boolean;
}

type Section = 'friends' | 'feed' | 'ranking';

type BoardKey = 'overall' | 'week' | 'streak' | string;

export const FriendsView: React.FC<Props> = ({ onOpenAccount, onDataChanged, startInDuel }) => {
  const me = useMe();
  const overview = useOverview();
  const [liveDuel, setLiveDuel] = useState<boolean>(() => !!startInDuel || !!competitionService.getCurrentRoomCode());
  const [section, setSection] = useState<Section>('friends');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [addName, setAddName] = useState('');
  const [adding, setAdding] = useState(false);
  const [feed, setFeed] = useState<WorkoutSummary[] | null>(null);
  const [openFriend, setOpenFriend] = useState<PublicUser | null>(null);
  const [copied, setCopied] = useState(false);
  const [board, setBoard] = useState<BoardKey>('overall');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!friendsApi.isLoggedIn()) return;
    setLoading(true);
    setError(null);
    try {
      await friendsApi.syncStats().catch(() => {});
      await refreshOverview();
      if (section === 'feed') setFeed(await friendsApi.feed(40));
    } catch (e) {
      setError(e instanceof FriendsError ? e.message : 'No se ha podido conectar.');
    } finally {
      setLoading(false);
    }
  }, [section]);

  useEffect(() => {
    if (me && !liveDuel) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id, liveDuel]);

  // Al abrir Actividad, las novedades se dan por vistas (se quedan marcadas mientras estás en la pestaña)
  const newInbox = unseenInbox(overview);
  useEffect(() => {
    if (section === 'feed' && newInbox > 0) markInboxSeen();
  }, [section, newInbox]);

  useEffect(() => {
    if (section === 'feed' && me) {
      friendsApi
        .feed(40)
        .then(setFeed)
        .catch((e) => setError(e instanceof FriendsError ? e.message : 'No se ha podido cargar la actividad.'));
    }
  }, [section, me]);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  // ---------- Duelo en vivo ----------
  if (liveDuel) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setLiveDuel(false)}
          className="mb-3 -ml-1 inline-flex items-center gap-1 text-xs font-semibold text-neutral-400 hover:text-white"
        >
          <ChevronLeft className="w-4 h-4" />
          Amigos
        </button>
        <CompetitionView />
      </div>
    );
  }

  // ---------- Sin cuenta ----------
  if (!me) {
    return (
      <AuthPanel
        onOpenLiveDuel={() => setLiveDuel(true)}
        onLoggedIn={(_me: Me, { restored }) => {
          if (restored) onDataChanged();
          friendsApi.backgroundSync();
        }}
      />
    );
  }

  const friends = overview?.friends || [];
  const incoming = overview?.incoming || [];
  const outgoing = overview?.outgoing || [];
  const invites = overview?.invites || [];

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addName.trim()) return;
    setAdding(true);
    setError(null);
    try {
      const r = await friendsApi.request(addName.trim());
      const name = addName.trim().replace(/^@/, '');
      flash(
        r === 'accepted'
          ? `Ya sois amigos con @${name} 🎉`
          : r === 'already'
          ? `@${name} ya es tu amigo`
          : r === 'pending'
          ? `Ya le enviaste solicitud a @${name}`
          : `Solicitud enviada a @${name}`
      );
      setAddName('');
      await refreshOverview();
    } catch (err) {
      setError(err instanceof FriendsError ? err.message : 'No se ha podido enviar.');
    } finally {
      setAdding(false);
    }
  };

  const act = async (id: string, fn: () => Promise<unknown>) => {
    setBusyId(id);
    setError(null);
    try {
      await fn();
      await refreshOverview();
    } catch (err) {
      setError(err instanceof FriendsError ? err.message : 'Algo ha fallado.');
    } finally {
      setBusyId(null);
    }
  };

  const challenge = async (friend: PublicUser) => {
    setOpenFriend(null);
    setBusyId(`ch_${friend.id}`);
    setError(null);
    try {
      await friendsApi.challenge(friend.id);
      setLiveDuel(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se ha podido crear el duelo.');
    } finally {
      setBusyId(null);
    }
  };

  const acceptInvite = async (inv: DuelInvite) => {
    setBusyId(inv.id);
    setError(null);
    try {
      const ok = await friendsApi.acceptInvite(inv);
      if (!ok) throw new Error(competitionService.getLastError() || 'El duelo ya no está disponible.');
      setLiveDuel(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se ha podido entrar al duelo.');
    } finally {
      setBusyId(null);
    }
  };

  const copyUser = async () => {
    try {
      await navigator.clipboard.writeText(`Agrégame en IronTrack: @${me.username}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sin portapapeles */
    }
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Mi tarjeta */}
      <div className="p-4 bg-gradient-to-br from-amber-500/15 via-neutral-900 to-neutral-900 border border-amber-500/25 rounded-3xl space-y-3">
        <div className="flex items-center gap-3">
          <Avatar user={me} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="text-lg font-black text-white truncate">{me.display_name}</p>
            <button onClick={copyUser} className="text-xs text-neutral-400 flex items-center gap-1">
              @{me.username}
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            <MyOverall />
          </div>
          <button
            onClick={load}
            className="p-2.5 rounded-xl bg-neutral-950/60 border border-neutral-800 text-neutral-300"
            aria-label="Actualizar"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setLiveDuel(true)}
            className="py-2.5 rounded-xl bg-neutral-950/60 border border-neutral-800 text-xs font-bold text-neutral-200 flex items-center justify-center gap-1.5"
          >
            <Swords className="w-4 h-4 text-amber-400" /> Duelo en vivo
          </button>
          <button
            onClick={onOpenAccount}
            className="py-2.5 rounded-xl bg-neutral-950/60 border border-neutral-800 text-xs font-bold text-neutral-200 flex items-center justify-center gap-1.5"
          >
            <Cloud className="w-4 h-4 text-sky-300" /> Cuenta y copia
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-emerald-300 text-xs">{notice}</div>
      )}
      <ErrorBox msg={error} />

      {/* Retos */}
      {invites.map((inv) => (
        <div key={inv.id} className="p-3.5 bg-amber-400/10 border border-amber-400/40 rounded-2xl space-y-2.5">
          <div className="flex items-center gap-2.5">
            <Avatar user={inv.from} size="sm" />
            <p className="text-sm text-white min-w-0">
              <b>{inv.from.display_name}</b> te reta a un duelo ⚔️
              <span className="block text-[11px] text-neutral-400">{timeAgo(inv.created_at)}</span>
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => acceptInvite(inv)}
              className="py-2.5 rounded-xl bg-amber-400 text-neutral-950 text-xs font-black flex items-center justify-center gap-1.5"
            >
              {busyId === inv.id && <Loader2 className="w-4 h-4 animate-spin" />}Aceptar reto
            </button>
            <button
              onClick={() => act(`d_${inv.id}`, () => friendsApi.declineInvite(inv))}
              className="py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-300 text-xs font-bold"
            >
              Ahora no
            </button>
          </div>
        </div>
      ))}

      {/* Solicitudes recibidas */}
      {incoming.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-500">Solicitudes de amistad</h3>
          {incoming.map((u) => (
            <div key={u.id} className="p-3 bg-neutral-900 border border-neutral-800 rounded-2xl flex items-center gap-2.5">
              <Avatar user={u} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-white truncate">{u.display_name}</p>
                <p className="text-[11px] text-neutral-500 truncate">@{u.username}</p>
              </div>
              <button
                onClick={() => act(u.id, () => friendsApi.respond(u.id, true))}
                className="px-3 py-2 rounded-xl bg-amber-400 text-neutral-950 text-xs font-black"
              >
                {busyId === u.id ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Aceptar'}
              </button>
              <button
                onClick={() => act(`r_${u.id}`, () => friendsApi.respond(u.id, false))}
                className="px-2.5 py-2 rounded-xl bg-neutral-800 text-neutral-300 text-xs font-bold"
              >
                No
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Pestañas internas */}
      <div className="flex p-1 bg-neutral-900 border border-neutral-800 rounded-2xl">
        {(
          [
            ['friends', 'Amigos', Users],
            ['feed', 'Actividad', Activity],
            ['ranking', 'Clasificación', Trophy],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setSection(id)}
            className={`flex-1 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              section === id ? 'bg-white text-neutral-950' : 'text-neutral-400'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
            {id === 'feed' && newInbox > 0 && (
              <span className="min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold leading-4">{newInbox}</span>
            )}
          </button>
        ))}
      </div>

      {section === 'friends' && (
        <div className="space-y-3">
          <form onSubmit={handleAdd} className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 text-sm">@</span>
              <input
                value={addName}
                onChange={(e) => setAddName(e.target.value.toLowerCase().replace(/[^a-z0-9_.@]/g, ''))}
                placeholder="usuario de tu amigo"
                autoCapitalize="none"
                autoCorrect="off"
                className="w-full bg-neutral-900 border border-neutral-800 focus:border-amber-400 rounded-xl pl-7 pr-3 py-3 text-sm text-white placeholder-neutral-600 outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={adding || addName.replace('@', '').length < 3}
              className="px-4 rounded-xl bg-amber-400 text-neutral-950 text-xs font-black flex items-center gap-1.5 disabled:opacity-40"
            >
              {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              Añadir
            </button>
          </form>

          {!overview && loading && (
            <div className="py-8 flex justify-center">
              <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
            </div>
          )}

          {overview && friends.length === 0 && (
            <div className="p-5 bg-neutral-900 border border-neutral-800 rounded-2xl text-center space-y-1">
              <p className="text-sm font-bold text-white">Aún no tienes amigos aquí</p>
              <p className="text-xs text-neutral-400">
                Pídeles su usuario y añádelos arriba, o pásales el tuyo: <b className="text-amber-300">@{me.username}</b>
              </p>
            </div>
          )}

          {friends.length > 0 && (
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl divide-y divide-neutral-800/80">
              {friends.map((f) => (
                <div key={f.id} className="p-3 flex items-center gap-2.5">
                  <button onClick={() => setOpenFriend(f)} className="flex items-center gap-2.5 min-w-0 flex-1 text-left">
                    <Avatar user={f} />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{f.display_name}</p>
                      <OverallChip user={f} />
                      <p className="text-[11px] text-neutral-500 truncate">
                        {f.last_workout_at ? `Entrenó ${timeAgo(f.last_workout_at)}` : 'Sin entrenos compartidos'}
                        {weekWorkoutsOf(f.summary) > 0 ? ` · ${weekWorkoutsOf(f.summary)} esta semana` : ''}
                      </p>
                    </div>
                  </button>
                  <button
                    onClick={() => challenge(f)}
                    disabled={!!busyId}
                    className="shrink-0 px-3 py-2 rounded-xl bg-neutral-800 text-amber-300 text-xs font-bold flex items-center gap-1"
                    aria-label={`Retar a ${f.display_name}`}
                  >
                    {busyId === `ch_${f.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Swords className="w-4 h-4" />}
                    Retar
                  </button>
                </div>
              ))}
            </div>
          )}

          {outgoing.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-500">Esperando respuesta</h3>
              {outgoing.map((u) => (
                <div key={u.id} className="flex items-center justify-between gap-2 text-xs text-neutral-400 px-1">
                  <span className="truncate">
                    {u.avatar} {u.display_name} <span className="text-neutral-600">@{u.username}</span>
                  </span>
                  <button
                    onClick={() => act(`o_${u.id}`, () => friendsApi.remove(u.id))}
                    className="text-[11px] font-bold text-neutral-500 hover:text-rose-300 shrink-0"
                  >
                    Cancelar
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === 'feed' && (
        <div className="space-y-2.5">
          {!feed && (
            <div className="py-8 flex justify-center">
              <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
            </div>
          )}
          {feed && feed.length === 0 && (
            <div className="p-5 bg-neutral-900 border border-neutral-800 rounded-2xl text-center text-xs text-neutral-400">
              Aquí saldrán tus entrenos y los de tus amigos cuando los terminéis.
            </div>
          )}
          {(overview?.inbox.length || 0) > 0 && (
            <div className="p-3 bg-neutral-900 border border-neutral-800 rounded-2xl space-y-2">
              <p className="text-xs font-bold text-white">Novedades en tus entrenos</p>
              {overview!.inbox.slice(0, 6).map((i, k) => (
                <div key={k} className="flex items-start gap-2 text-xs">
                  <span className="text-base leading-none">{i.user.avatar}</span>
                  <p className="min-w-0 flex-1 text-neutral-300">
                    <b className="text-white">{i.user.display_name}</b>{' '}
                    {i.kind === 'reaction' ? `reaccionó ${i.emoji}` : `comentó: “${i.body}”`}
                    {i.title ? <span className="text-neutral-500"> en {i.title}</span> : null}
                    <span className="block text-[10px] text-neutral-500">
                      {timeAgo(i.at)}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          )}
          {feed?.map((w) => (
            <FeedCard key={`${w.user?.id}_${w.workout_id}`} w={w} meId={me.id} />
          ))}
        </div>
      )}

      {section === 'ranking' && <Leaderboard me={me} friends={friends} board={board} setBoard={setBoard} onOpen={setOpenFriend} />}

      {openFriend && (
        <FriendProfileModal
          friend={openFriend}
          onClose={() => setOpenFriend(null)}
          onChallenge={challenge}
          onRemoved={() => {
            setOpenFriend(null);
            refreshOverview();
          }}
          onRoutineCopied={onDataChanged}
        />
      )}
    </div>
  );
};

const MyOverall: React.FC = () => {
  const o = useMemo(() => buildPublicStats().summary.overall, []);
  if (!o) return <p className="text-[11px] text-neutral-500">Termina entrenos para tener rango</p>;
  const cfg = TIER_CONFIG[o.tier];
  return (
    <p className={`text-[11px] font-bold ${cfg.textColor}`}>
      {cfg.badge} {cfg.name.split(' ')[0]} · {o.score.toFixed(1).replace('.', ',')}
    </p>
  );
};

// ---------- Clasificación ----------

const LIFT_SHORT: Record<string, string> = {
  ex_bench_press_barbell: 'Banca',
  ex_barbell_back_squat: 'Sentadilla',
  ex_deadlift_conventional: 'Peso muerto',
  ex_overhead_press_barbell: 'Militar',
  ex_barbell_bent_over_row: 'Remo',
};

const Leaderboard: React.FC<{
  me: Me;
  friends: PublicUser[];
  board: BoardKey;
  setBoard: (b: BoardKey) => void;
  onOpen: (u: PublicUser) => void;
}> = ({ me, friends, board, setBoard, onOpen }) => {
  // Mis datos siempre frescos (los del servidor pueden ir un poco por detrás)
  const mine = useMemo(() => ({ ...me, summary: buildPublicStats().summary }), [me]);
  const people = [mine, ...friends];

  const boards: [BoardKey, string][] = [
    ['overall', 'General'],
    ['week', 'Esta semana'],
    ['streak', 'Racha'],
    ...LIFT_BENCHMARKS.map((b) => [b.defaultExerciseId, LIFT_SHORT[b.defaultExerciseId] || b.name] as [BoardKey, string]),
  ];

  const valueOf = (u: PublicUser): { v: number; label: string; sub?: string } | null => {
    const s = u.summary || {};
    if (board === 'overall') {
      if (!s.overall) return null;
      return { v: s.overall.score, label: s.overall.score.toFixed(1).replace('.', ','), sub: `${s.overall.badge} ${s.overall.tierName.split(' ')[0]}` };
    }
    if (board === 'week') {
      const n = weekWorkoutsOf(s);
      return { v: n, label: `${n}`, sub: n === 1 ? 'entreno' : 'entrenos' };
    }
    if (board === 'streak') {
      const n = s.streakWeeks || 0;
      return { v: n, label: `${n}`, sub: n === 1 ? 'semana' : 'semanas' };
    }
    const r = s.base?.[board];
    if (!r || typeof r.score !== 'number') return null;
    const cfg = r.tier ? TIER_CONFIG[r.tier] : null;
    return {
      v: r.score,
      label: `${String(r.multiplier).replace('.', ',')}×`,
      sub: `${cfg ? `${cfg.badge} ${cfg.name.split(' ')[0]} · ` : ''}${Math.round(r.e1rm)} kg`,
    };
  };

  const rows = people
    .map((u) => ({ u, val: valueOf(u) }))
    .sort((a, b) => (b.val?.v ?? -1) - (a.val?.v ?? -1));

  return (
    <div className="space-y-3">
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
        {boards.map(([id, label]) => (
          <button
            key={id}
            onClick={() => setBoard(id)}
            className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap ${
              board === id ? 'bg-white text-neutral-950 font-bold' : 'bg-neutral-900 text-neutral-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl divide-y divide-neutral-800/80">
        {rows.map(({ u, val }, i) => {
          const isMe = u.id === me.id;
          return (
            <button
              key={u.id}
              onClick={() => !isMe && onOpen(u)}
              className={`w-full p-3 flex items-center gap-2.5 text-left ${isMe ? 'bg-amber-400/5' : ''}`}
            >
              <span className={`w-6 text-center text-sm font-black ${i === 0 && val ? 'text-amber-400' : 'text-neutral-500'}`}>
                {val ? (i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1) : '–'}
              </span>
              <Avatar user={u} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-white truncate">
                  {u.display_name}
                  {isMe && <span className="text-[10px] text-amber-400 font-bold ml-1.5">TÚ</span>}
                </p>
                <p className="text-[11px] text-neutral-500 truncate">{val?.sub || 'Sin datos'}</p>
              </div>
              <span className="text-base font-black text-white font-mono shrink-0">{val?.label ?? '—'}</span>
            </button>
          );
        })}
      </div>
      {friends.length === 0 && (
        <p className="text-xs text-neutral-500 text-center">Añade amigos para competir en la clasificación.</p>
      )}
      <p className="text-[10px] text-neutral-500">
        La puntuación va de 0 a 5 (1 = Principiante, 2 = Intermedio, 3 = Avanzado, 4 = Élite, 5 = Titán) y tiene en cuenta
        el peso corporal de cada uno. Se actualiza cuando cada uno abre la app.
      </p>
    </div>
  );
};
