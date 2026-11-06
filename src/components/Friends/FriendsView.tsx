import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Copy, Check, Loader2, RefreshCw, Swords, UserPlus, Users, Activity } from 'lucide-react';
import { EmptyState, Segmented, Sheet, SkeletonRows, Chips } from '../ui/Sheet';
import { MascotArt } from '../Mascot/Mascot';
import { friendMascot } from '../../utils/mascot';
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
import { LIFT_BENCHMARKS } from '../../utils/ranks';
import { AuthPanel } from './AuthPanel';
import { FriendProfileModal } from './FriendProfileModal';
import { markInboxSeen, refreshOverview, unseenInbox, useMe, useOverview } from './friendsStore';
import { Avatar, ErrorBox, FeedCard, OverallChip, ReactionIcon, tierShort } from './shared';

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
  const [addOpen, setAddOpen] = useState(false);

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
          className="mb-2 -ml-1 h-11 inline-flex items-center gap-0.5 text-[15px] text-neutral-400"
        >
          <ChevronLeft className="w-5 h-5" />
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
      setAddOpen(false);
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

  const rowBtn = 'h-9 px-3.5 rounded-[10px] text-[13px] font-semibold flex items-center justify-center gap-1.5';

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      {/* Título */}
      <div className="flex items-center justify-between pt-1">
        <h1 className="screen-title">Amigos</h1>
        <div className="flex items-center gap-1.5">
          <button
            onClick={load}
            aria-label="Actualizar"
            className="w-10 h-10 rounded-xl text-neutral-400 flex items-center justify-center active:bg-neutral-900"
          >
            <RefreshCw className={`w-[18px] h-[18px] ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={() => setLiveDuel(true)}
            aria-label="Duelo en vivo"
            className="w-10 h-10 rounded-xl bg-neutral-900 text-white flex items-center justify-center active:bg-neutral-800"
          >
            <Swords className="w-[18px] h-[18px]" />
          </button>
          <button
            onClick={() => setAddOpen(true)}
            aria-label="Añadir amigo"
            className="w-10 h-10 rounded-xl bg-neutral-900 text-white flex items-center justify-center active:bg-neutral-800"
          >
            <UserPlus className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>

      <Segmented
        label="Secciones de amigos"
        value={section}
        onChange={setSection}
        options={[
          { id: 'friends', label: 'Amigos' },
          { id: 'feed', label: 'Actividad', badge: newInbox },
          { id: 'ranking', label: 'Clasificación' },
        ]}
      />

      {notice && (
        <div className="p-3 rounded-xl bg-[#0F2A20] text-[#7BD8B1] text-[13px] flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}
      <ErrorBox msg={error} />

      {/* Retos */}
      {invites.map((inv) => (
        <div key={inv.id} className="p-4 bg-amber-950 border border-amber-900 rounded-2xl space-y-3">
          <div className="flex items-center gap-3">
            <Avatar user={inv.from} size="md" />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] text-white">
                <b className="font-semibold">{inv.from.display_name}</b> te reta a un duelo
              </p>
              <p className="text-xs text-amber-300/80">{timeAgo(inv.created_at)}</p>
            </div>
            <Swords className="w-5 h-5 text-amber-400 shrink-0" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => acceptInvite(inv)} className={`${rowBtn} h-11 bg-amber-400 text-neutral-950 font-bold`}>
              {busyId === inv.id && <Loader2 className="w-4 h-4 animate-spin" />}Aceptar
            </button>
            <button
              onClick={() => act(`d_${inv.id}`, () => friendsApi.declineInvite(inv))}
              className={`${rowBtn} h-11 bg-neutral-900/70 text-neutral-300`}
            >
              Ahora no
            </button>
          </div>
        </div>
      ))}

      {section === 'friends' && (
        <div className="space-y-5">
          {/* Solicitudes recibidas */}
          {incoming.length > 0 && (
            <section className="space-y-2">
              <h2 className="section-label">Solicitudes · {incoming.length}</h2>
              <div className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
                {incoming.map((u) => (
                  <div key={u.id} className="px-4 py-3 flex items-center gap-3">
                    <Avatar user={u} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold text-white truncate">{u.display_name}</p>
                      <p className="text-[13px] text-neutral-500 truncate">@{u.username}</p>
                    </div>
                    <button onClick={() => act(u.id, () => friendsApi.respond(u.id, true))} className={`${rowBtn} bg-amber-400 text-neutral-950 font-bold`}>
                      {busyId === u.id ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Aceptar'}
                    </button>
                    <button
                      onClick={() => act(`r_${u.id}`, () => friendsApi.respond(u.id, false))}
                      aria-label={`Rechazar a ${u.display_name}`}
                      className={`${rowBtn} px-2.5 bg-neutral-800 text-neutral-300`}
                    >
                      No
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Invita */}
          <button onClick={copyUser} className="w-full flex items-center gap-3 p-4 bg-neutral-900 rounded-2xl text-left active:bg-neutral-800/70">
            <span className="w-10 h-10 rounded-xl bg-amber-950 text-amber-400 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-semibold text-white">Invita a tu gente</span>
              <span className="block text-[13px] text-neutral-400 truncate">
                Tu usuario es <span className="text-amber-300 font-semibold">@{me.username}</span>
              </span>
            </span>
            <span className={`shrink-0 text-[13px] font-semibold flex items-center gap-1 ${copied ? 'text-[#3FB68B]' : 'text-neutral-300'}`}>
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copiado' : 'Copiar'}
            </span>
          </button>

          {!overview && loading && <SkeletonRows rows={3} />}

          {overview && friends.length === 0 && (
            <EmptyState
              icon={<UserPlus className="w-6 h-6" />}
              title="Aún no tienes amigos aquí"
              text="Pídeles su usuario y añádelos para ver sus entrenos y competir."
              action={{ label: 'Añadir amigo', onClick: () => setAddOpen(true) }}
            />
          )}

          {friends.length > 0 && (
            <section className="space-y-2">
              <h2 className="section-label">Tus amigos · {friends.length}</h2>
              <div className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
                {friends.map((f) => {
                  const week = weekWorkoutsOf(f.summary);
                  return (
                    <div key={f.id} className="pl-4 pr-3 py-3 flex items-center gap-3">
                      <button onClick={() => setOpenFriend(f)} className="flex items-center gap-3 min-w-0 flex-1 text-left">
                        <Avatar user={f} size="md" />
                        <span className="min-w-0">
                          <span className="block text-[15px] font-semibold text-white truncate">{f.display_name}</span>
                          <span className="block text-[13px] text-neutral-500 truncate">
                            <OverallChip user={f} />
                            {' · '}
                            {f.last_workout_at ? `entrenó ${timeAgo(f.last_workout_at)}` : 'sin entrenos'}
                            {week > 0 ? ` · ${week} esta semana` : ''}
                          </span>
                        </span>
                      </button>
                      {(() => {
                        const fm = friendMascot(f.summary?.streakWeeks, f.last_workout_at);
                        return <MascotArt stage={fm.stage} mood={fm.mood} size={34} label={`${fm.name}, ${fm.streak} semanas`} />;
                      })()}
                      <button
                        onClick={() => challenge(f)}
                        disabled={!!busyId}
                        className={`${rowBtn} bg-neutral-800 text-amber-300 shrink-0`}
                        aria-label={`Retar a ${f.display_name}`}
                      >
                        {busyId === `ch_${f.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Retar'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {outgoing.length > 0 && (
            <section className="space-y-2">
              <h2 className="section-label">Esperando respuesta</h2>
              <div className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
                {outgoing.map((u) => (
                  <div key={u.id} className="px-4 py-2.5 flex items-center gap-3">
                    <Avatar user={u} size="sm" />
                    <span className="flex-1 min-w-0 text-sm text-neutral-300 truncate">
                      {u.display_name} <span className="text-neutral-500">@{u.username}</span>
                    </span>
                    <button
                      onClick={() => act(`o_${u.id}`, () => friendsApi.remove(u.id))}
                      className="text-[13px] font-semibold text-neutral-500 shrink-0"
                    >
                      Cancelar
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {section === 'feed' && (
        <div className="space-y-3">
          {(overview?.inbox.length || 0) > 0 && (
            <section className="space-y-2">
              <h2 className="section-label">En tus entrenos</h2>
              <div className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
                {overview!.inbox.slice(0, 6).map((i, k) => (
                  <div key={k} className="px-4 py-3 flex items-start gap-3">
                    <span className="relative shrink-0">
                      <Avatar user={i.user} size="sm" />
                      {i.kind === 'reaction' && i.emoji && (
                        <span className="absolute -bottom-1 -right-1 w-[18px] h-[18px] rounded-full bg-amber-400 text-neutral-950 flex items-center justify-center">
                          <ReactionIcon emoji={i.emoji} size={11} />
                        </span>
                      )}
                    </span>
                    <p className="min-w-0 flex-1 text-sm text-neutral-300 leading-5">
                      <b className="font-semibold text-white">{i.user.display_name}</b>{' '}
                      {i.kind === 'reaction' ? 'reaccionó' : `comentó: “${i.body}”`}
                      {i.title ? <span className="text-neutral-500"> en {i.title}</span> : null}
                      <span className="block text-xs text-neutral-500">{timeAgo(i.at)}</span>
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
          {!feed && <SkeletonRows rows={2} tall />}
          {feed && feed.length === 0 && (
            <EmptyState
              icon={<Activity className="w-6 h-6" />}
              title="Todavía no hay actividad"
              text="Aquí saldrán tus entrenos y los de tus amigos cuando los terminéis."
            />
          )}
          {feed?.map((w) => (
            <FeedCard key={`${w.user?.id}_${w.workout_id}`} w={w} meId={me.id} />
          ))}
        </div>
      )}

      {section === 'ranking' && <Leaderboard me={me} friends={friends} board={board} setBoard={setBoard} onOpen={setOpenFriend} />}

      {/* Añadir amigo */}
      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Añadir amigo" subtitle="Escribe su usuario de IronTrack">
        <form onSubmit={handleAdd} className="space-y-3">
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500">@</span>
            <input
              autoFocus
              value={addName}
              onChange={(e) => setAddName(e.target.value.toLowerCase().replace(/[^a-z0-9_.@]/g, ''))}
              placeholder="usuario"
              aria-label="Usuario de tu amigo"
              autoCapitalize="none"
              autoCorrect="off"
              className="w-full h-12 bg-neutral-950 border border-neutral-700 focus:border-amber-400 rounded-xl pl-8 pr-3 text-base text-white placeholder-neutral-500 outline-none"
            />
          </div>
          <ErrorBox msg={addOpen ? error : null} />
          <button
            type="submit"
            disabled={adding || addName.replace('@', '').length < 3}
            className="w-full h-12 rounded-[14px] bg-amber-400 text-neutral-950 text-[15px] font-bold flex items-center justify-center gap-2 disabled:opacity-40"
          >
            {adding && <Loader2 className="w-4 h-4 animate-spin" />}
            Enviar solicitud
          </button>
        </form>
      </Sheet>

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
      return { v: s.overall.score, label: s.overall.score.toFixed(1).replace('.', ','), sub: s.overall.tierName.split(' ')[0] };
    }
    if (board === 'week') {
      const n = weekWorkoutsOf(s);
      return { v: n, label: `${n}`, sub: n === 1 ? 'entreno' : 'entrenos' };
    }
    if (board === 'streak') {
      const n = s.streakWeeks || 0;
      return { v: n, label: `${n}`, sub: `${n === 1 ? 'semana' : 'semanas'} · ${friendMascot(n, null).name}` };
    }
    const r = s.base?.[board];
    if (!r || typeof r.score !== 'number') return null;
    return {
      v: r.score,
      label: `${String(r.multiplier).replace('.', ',')}×`,
      sub: `${r.tier ? `${tierShort(r.tier)} · ` : ''}${Math.round(r.e1rm)} kg`,
    };
  };

  const rows = people
    .map((u) => ({ u, val: valueOf(u) }))
    .sort((a, b) => (b.val?.v ?? -1) - (a.val?.v ?? -1));
  const ranked = rows.filter((r) => r.val);
  const podium = ranked.length >= 3 ? ranked.slice(0, 3) : [];
  const rest = podium.length ? rows.slice(3) : rows;
  const order = podium.length ? [podium[1], podium[0], podium[2]] : [];

  return (
    <div className="space-y-4">
      <Chips value={board} onChange={setBoard} options={boards.map(([id, label]) => ({ id, label }))} />

      {podium.length > 0 && (
        <div className="grid grid-cols-3 gap-2 items-end pt-2">
          {order.map(({ u, val }) => {
            const pos = podium.findIndex((p) => p.u.id === u.id);
            const h = pos === 0 ? 'h-[104px]' : pos === 1 ? 'h-[80px]' : 'h-[64px]';
            return (
              <button key={u.id} onClick={() => u.id !== me.id && onOpen(u)} className="flex flex-col items-center gap-2 min-w-0">
                <Avatar user={u} size={pos === 0 ? 'lg' : 'md'} ring={pos === 0} />
                <span className="text-[13px] font-semibold text-white truncate max-w-full">{u.id === me.id ? 'Tú' : u.display_name}</span>
                <span
                  className={`w-full ${h} rounded-t-xl flex flex-col items-center justify-start pt-2.5 ${
                    pos === 0 ? 'bg-amber-400 text-neutral-950' : 'bg-neutral-900 text-white'
                  }`}
                >
                  <span className="font-mono text-[22px] leading-6 font-bold">{val!.label}</span>
                  <span className={`text-[11px] font-semibold ${pos === 0 ? 'text-neutral-900/70' : 'text-neutral-500'}`}>{pos + 1}º</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {rest.length > 0 && (
        <div className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
          {rest.map(({ u, val }) => {
            const isMe = u.id === me.id;
            const i = rows.findIndex((r) => r.u.id === u.id);
            return (
              <button
                key={u.id}
                onClick={() => !isMe && onOpen(u)}
                className={`w-full px-4 py-3 flex items-center gap-3 text-left ${isMe ? 'bg-amber-950/50' : ''}`}
              >
                <span className="w-6 text-center font-mono text-[15px] font-semibold text-neutral-500">{val ? i + 1 : '–'}</span>
                <Avatar user={u} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-white truncate">
                    {u.display_name}
                    {isMe && <span className="ml-1.5 text-[11px] font-bold text-amber-400">TÚ</span>}
                  </span>
                  <span className="block text-[13px] text-neutral-500 truncate">{val?.sub || 'Sin datos'}</span>
                </span>
                <span className="font-mono text-lg font-bold text-white shrink-0">{val?.label ?? '—'}</span>
              </button>
            );
          })}
        </div>
      )}

      {friends.length === 0 && <p className="text-[13px] text-neutral-500 text-center">Añade amigos para competir en la clasificación.</p>}
      <p className="text-xs leading-[18px] text-neutral-500">
        La puntuación va de 0 a 5 (1 Principiante · 2 Intermedio · 3 Avanzado · 4 Élite · 5 Titán) y tiene en cuenta el peso corporal
        de cada uno.
      </p>
    </div>
  );
};
