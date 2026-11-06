import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Swords, UserMinus, Loader2, CopyPlus, Check, MoreHorizontal } from 'lucide-react';
import { ListGroup, MenuRow, Segmented, Sheet, SkeletonRows } from '../ui/Sheet';
import { storage } from '../../utils/storage';
import { SharedRoutine } from '../../utils/friendsApi';
import { buildPublicStats, FriendProfile, friendsApi, FriendsError, PublicUser, timeAgo } from '../../utils/friendsApi';
import { ExerciseRank, rankValueText } from '../../utils/exerciseRanks';
import { Avatar, ErrorBox, FeedCard, OverallChip, TIER_TEXT, tierShort } from './shared';
import { MascotArt } from '../Mascot/Mascot';
import { friendMascot } from '../../utils/mascot';
import { KindChip } from '../Ranks/AllExerciseRanks';

interface Props {
  friend: PublicUser;
  onClose: () => void;
  onChallenge: (friend: PublicUser) => void;
  onRemoved: () => void;
  /** Se ha copiado una rutina (para refrescar la lista de rutinas) */
  onRoutineCopied?: () => void;
}

type Outcome = 1 | 0 | -1;

/** ¿Quién gana en este ejercicio? 1 = tú, -1 = tu amigo */
export function compareRanks(mine: ExerciseRank, theirs: ExerciseRank): Outcome {
  let a: number;
  let b: number;
  let tol: number;
  if (typeof mine.score === 'number' && typeof theirs.score === 'number') {
    [a, b, tol] = [mine.score, theirs.score, 0.02];
  } else if (mine.kind === 'kg') {
    [a, b, tol] = [mine.e1rm, theirs.e1rm, 0.5];
  } else if (mine.kind === 'maxreps' || mine.kind === 'reps') {
    [a, b, tol] = [mine.reps, theirs.reps, 0.5];
  } else {
    [a, b, tol] = [mine.multiplier, theirs.multiplier, 0.01];
  }
  if (Math.abs(a - b) <= tol) return 0;
  return a > b ? 1 : -1;
}

/** Valores comparables de los dos (misma unidad) para dibujar las barras */
function pairValues(a?: ExerciseRank, b?: ExerciseRank): [number, number] {
  const r = a || b;
  if (!r) return [0, 0];
  const v = (x: ExerciseRank | undefined, k: 'score' | 'e1rm' | 'reps' | 'multiplier') => (x ? Number(x[k]) || 0 : 0);
  if (typeof a?.score === 'number' && typeof b?.score === 'number') return [v(a, 'score'), v(b, 'score')];
  if (r.kind === 'kg') return [v(a, 'e1rm'), v(b, 'e1rm')];
  if (r.kind === 'maxreps' || r.kind === 'reps') return [v(a, 'reps'), v(b, 'reps')];
  return [v(a, 'multiplier'), v(b, 'multiplier')];
}

export const FriendProfileModal: React.FC<Props> = ({ friend, onClose, onChallenge, onRemoved, onRoutineCopied }) => {
  const [copied, setCopied] = useState<Record<string, string>>({});
  const allExercises = useMemo(() => storage.getExercises(), []);
  const exName = (id: string) => allExercises.find((e) => e.id === id)?.name;

  const copyRoutine = (r: SharedRoutine) => {
    const known = r.exercises.filter((e) => exName(e.exerciseId));
    const skipped = r.exercises.length - known.length;
    // Las superseries se renombran para que no choquen con las tuyas
    const ssMap: Record<string, string> = {};
    storage.saveRoutine({
      id: `routine_${Date.now()}`,
      title: r.title,
      description: r.description,
      folder: `De ${friend.display_name}`,
      color: r.color || '#f59e0b',
      exercises: known.map((e) => ({
        ...e,
        defaultWeight: 0,
        supersetId: e.supersetId ? (ssMap[e.supersetId] ||= `ss_${Math.random().toString(36).slice(2, 9)}`) : undefined,
      })),
    });
    setCopied((c) => ({
      ...c,
      [r.id]: skipped > 0 ? `Copiada (sin ${skipped} ejercicio${skipped > 1 ? 's' : ''} personalizado${skipped > 1 ? 's' : ''})` : 'Copiada a tus rutinas',
    }));
    onRoutineCopied?.();
  };

  const [profile, setProfile] = useState<FriendProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [onlyCommon, setOnlyCommon] = useState(true);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'vs' | 'routines' | 'workouts'>('vs');
  const [menu, setMenu] = useState(false);

  const mine = useMemo(() => buildPublicStats(), []);

  useEffect(() => {
    friendsApi
      .profile(friend.id)
      .then(setProfile)
      .catch((e) => setError(e instanceof FriendsError ? e.message : 'No se ha podido cargar.'));
  }, [friend.id]);

  const rows = useMemo(() => {
    if (!profile) return [];
    const theirs = new Map((profile.records || []).map((r) => [r.id, r]));
    const myMap = new Map(mine.records.map((r) => [r.id, r]));
    const ids = new Set([...myMap.keys(), ...theirs.keys()]);
    return [...ids]
      .map((id) => {
        const a = myMap.get(id);
        const b = theirs.get(id);
        return { id, name: (a || b)!.name, kind: (a || b)!.kind, a, b, outcome: a && b ? compareRanks(a, b) : null };
      })
      .sort((x, y) => {
        const common = Number(!!(y.a && y.b)) - Number(!!(x.a && x.b));
        if (common) return common;
        return ((y.a?.score ?? y.b?.score ?? 0) as number) - ((x.a?.score ?? x.b?.score ?? 0) as number);
      });
  }, [profile, mine]);

  const common = rows.filter((r) => r.outcome !== null);
  const wins = common.filter((r) => r.outcome === 1).length;
  const losses = common.filter((r) => r.outcome === -1).length;
  const ties = common.length - wins - losses;
  const shown = onlyCommon ? common : rows;

  const remove = async () => {
    setBusy(true);
    try {
      await friendsApi.remove(friend.id);
      onRemoved();
    } catch (e) {
      setError(e instanceof FriendsError ? e.message : 'No se ha podido eliminar.');
      setBusy(false);
    }
  };

  const myOverall = mine.summary.overall;
  const theirOverall = (profile || friend).summary?.overall;

  const fmt = (n?: number) => (typeof n === 'number' ? n.toFixed(1).replace('.', ',') : '—');

  return (
    <div className="fixed inset-0 z-50 bg-neutral-950 overflow-y-auto animate-screen">
      <div
        className="max-w-lg mx-auto px-4 space-y-5"
        style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top))', paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
      >
        <div className="flex items-center justify-between h-12">
          <button onClick={onClose} className="h-11 -ml-1 flex items-center gap-0.5 text-neutral-400 text-[15px]">
            <ChevronLeft className="w-5 h-5" />
            Amigos
          </button>
          <button
            onClick={() => setMenu(true)}
            aria-label="Más opciones"
            className="w-10 h-10 rounded-xl text-neutral-400 flex items-center justify-center active:bg-neutral-900"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>

        {/* Cabecera */}
        <div className="flex flex-col items-center text-center gap-2.5">
          <Avatar user={friend} size="xl" />
          <div>
            <h1 className="text-[22px] font-bold text-white">{friend.display_name}</h1>
            <p className="text-[13px] text-neutral-500">
              @{friend.username}
              {friend.summary?.lastWorkoutAt ? ` · entrenó ${timeAgo(friend.summary.lastWorkoutAt)}` : ''}
            </p>
          </div>
          {(() => {
            const fm = friendMascot((profile || friend).summary?.streakWeeks, friend.last_workout_at);
            return (
              <div className="flex items-center gap-2 pr-3 rounded-2xl bg-neutral-900">
                <MascotArt stage={fm.stage} mood={fm.mood} size={52} label={`Su mancuerna: ${fm.name}`} />
                <span className="text-left">
                  <span className="block text-[13px] font-semibold text-white">{fm.name}</span>
                  <span className="block text-xs text-neutral-500">
                    {fm.streak} {fm.streak === 1 ? 'semana seguida' : 'semanas seguidas'}
                  </span>
                </span>
              </div>
            );
          })()}
          <button
            onClick={() => onChallenge(friend)}
            className="h-11 px-6 rounded-xl bg-amber-400 text-neutral-950 text-[15px] font-bold flex items-center gap-2"
          >
            <Swords className="w-4 h-4" />
            Retar a un duelo
          </button>
        </div>

        {/* Marcador */}
        <div className="bg-neutral-900 rounded-2xl p-4 space-y-3">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center">
            <div className="text-left">
              <p className="text-xs text-neutral-500">Tú</p>
              <p className="font-mono text-[30px] leading-9 font-bold text-white">{fmt(myOverall?.score)}</p>
              <p className="text-xs font-semibold" style={{ color: myOverall ? TIER_TEXT[myOverall.tier] : undefined }}>
                {myOverall ? tierShort(myOverall.tier) : 'Sin rango'}
              </p>
            </div>
            <p className="section-label">Rango</p>
            <div className="text-right">
              <p className="text-xs text-neutral-500 truncate">{friend.display_name}</p>
              <p className="font-mono text-[30px] leading-9 font-bold text-white">{fmt(theirOverall?.score)}</p>
              <p className="text-xs font-semibold" style={{ color: theirOverall ? TIER_TEXT[theirOverall.tier] : undefined }}>
                {theirOverall ? tierShort(theirOverall.tier) : <OverallChip user={profile || friend} />}
              </p>
            </div>
          </div>
          {profile &&
            (common.length > 0 ? (
              <div className="space-y-1.5">
                <div className="flex h-2 rounded-full overflow-hidden bg-neutral-800">
                  <span className="bg-amber-400" style={{ width: `${(wins / common.length) * 100}%` }} />
                  <span className="bg-neutral-600" style={{ width: `${(ties / common.length) * 100}%` }} />
                  <span className="bg-[#8FB4FF]" style={{ width: `${(losses / common.length) * 100}%` }} />
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-amber-400 font-semibold">Ganas {wins}</span>
                  {ties > 0 && <span className="text-neutral-500">Empate {ties}</span>}
                  <span className="text-[#8FB4FF] font-semibold">Gana {losses}</span>
                </div>
              </div>
            ) : (
              <p className="text-[13px] text-center text-neutral-500">Aún no tenéis ejercicios en común.</p>
            ))}
        </div>

        <ErrorBox msg={error} />
        {!profile && !error && <SkeletonRows rows={4} />}

        {profile && (
          <>
            <Segmented
              label="Perfil"
              value={tab}
              onChange={setTab}
              options={[
                { id: 'vs', label: 'Cara a cara' },
                { id: 'routines', label: `Rutinas${profile.routines?.length ? ` · ${profile.routines.length}` : ''}` },
                { id: 'workouts', label: 'Entrenos' },
              ]}
            />

            {tab === 'vs' && (
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-neutral-500">Tú ← → {friend.display_name}</span>
                  <button onClick={() => setOnlyCommon((v) => !v)} className="text-[13px] font-semibold text-amber-400">
                    {onlyCommon ? `Ver todos (${rows.length})` : 'Solo en común'}
                  </button>
                </div>
                {shown.length === 0 ? (
                  <p className="text-[13px] text-neutral-500 text-center py-6">Nada que comparar todavía.</p>
                ) : (
                  <div className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
                    {shown.map((r) => {
                      const [va, vb] = pairValues(r.a, r.b);
                      const max = Math.max(va, vb, 0.0001);
                      return (
                        <div key={r.id} className="px-4 py-3 space-y-2">
                          <div className="flex items-center justify-center gap-1.5 min-w-0">
                            <p className="text-[13px] font-medium text-neutral-200 truncate">{r.name}</p>
                            <KindChip kind={r.kind} />
                          </div>
                          <div className="grid grid-cols-[1fr_1fr] gap-1.5 items-center">
                            <div className="flex items-center gap-2 justify-end">
                              <span className={`font-mono text-[13px] ${r.outcome === 1 ? 'text-amber-300 font-semibold' : 'text-neutral-400'}`}>
                                {r.a ? rankValueText(r.a) : '—'}
                              </span>
                              <span className="w-[45%] h-2 rounded-full bg-neutral-800 flex justify-end overflow-hidden">
                                <span
                                  className={r.outcome === 1 ? 'bg-amber-400' : 'bg-neutral-500'}
                                  style={{ width: `${(va / max) * 100}%` }}
                                />
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="w-[45%] h-2 rounded-full bg-neutral-800 overflow-hidden flex">
                                <span
                                  className={r.outcome === -1 ? 'bg-[#8FB4FF]' : 'bg-neutral-500'}
                                  style={{ width: `${(vb / max) * 100}%` }}
                                />
                              </span>
                              <span className={`font-mono text-[13px] ${r.outcome === -1 ? 'text-[#8FB4FF] font-semibold' : 'text-neutral-400'}`}>
                                {r.b ? rankValueText(r.b) : '—'}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                <p className="text-xs leading-[18px] text-neutral-500">
                  Con rango se compara el nivel según el peso corporal de cada uno; en máquinas, el 1RM estimado en kg.
                </p>
              </section>
            )}

            {tab === 'routines' &&
              ((profile.routines?.length || 0) === 0 ? (
                <p className="text-[13px] text-neutral-500 text-center py-6">No tiene rutinas compartidas.</p>
              ) : (
                <div className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
                  {profile.routines!.map((r) => (
                    <div key={r.id} className="px-4 py-3.5 space-y-2">
                      <div className="flex items-center gap-3">
                        <span className="w-1 h-9 rounded-full shrink-0" style={{ backgroundColor: r.color || '#F5A524' }} />
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-semibold text-white truncate">{r.title}</p>
                          <p className="text-[13px] text-neutral-500">{r.exercises.length} ejercicios</p>
                        </div>
                        <button
                          onClick={() => copyRoutine(r)}
                          disabled={!!copied[r.id]}
                          className={`shrink-0 h-9 px-3.5 rounded-[10px] text-[13px] font-semibold flex items-center gap-1.5 ${
                            copied[r.id] ? 'bg-[#0F2A20] text-[#7BD8B1]' : 'bg-neutral-800 text-white'
                          }`}
                        >
                          {copied[r.id] ? <Check className="w-4 h-4" /> : <CopyPlus className="w-4 h-4" />}
                          {copied[r.id] ? 'Copiada' : 'Copiar'}
                        </button>
                      </div>
                      <p className="text-[13px] text-neutral-400 leading-5 pl-4">
                        {r.exercises.map((e) => `${e.targetSets}× ${exName(e.exerciseId) || 'Ejercicio personalizado'}`).join(' · ')}
                      </p>
                      {copied[r.id] && <p className="text-xs text-[#7BD8B1] pl-4">{copied[r.id]}. Pon tus pesos al empezar.</p>}
                    </div>
                  ))}
                </div>
              ))}

            {tab === 'workouts' && (
              <div className="space-y-3">
                {profile.workouts.length === 0 ? (
                  <p className="text-[13px] text-neutral-500 text-center py-6">Todavía no ha compartido entrenos.</p>
                ) : (
                  profile.workouts.slice(0, 8).map((w) => <FeedCard key={w.workout_id} w={w} showUser={false} ownerId={friend.id} />)
                )}
              </div>
            )}
          </>
        )}
      </div>

      <Sheet open={menu} onClose={() => { setMenu(false); setConfirmRemove(false); }} title={friend.display_name}>
        {confirmRemove ? (
          <div className="space-y-3">
            <p className="text-sm text-neutral-400">Dejaréis de ver vuestros entrenos. Podéis volver a agregaros cuando queráis.</p>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setConfirmRemove(false)} className="h-12 rounded-xl bg-neutral-800 text-white text-sm font-semibold">
                Cancelar
              </button>
              <button onClick={remove} disabled={busy} className="h-12 rounded-xl bg-[#E5484D] text-white text-sm font-bold flex items-center justify-center gap-1.5">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}Eliminar
              </button>
            </div>
          </div>
        ) : (
          <ListGroup className="bg-neutral-800/60">
            <MenuRow icon={<UserMinus className="w-5 h-5" />} label="Eliminar de amigos" danger onClick={() => setConfirmRemove(true)} />
          </ListGroup>
        )}
      </Sheet>
    </div>
  );
};
