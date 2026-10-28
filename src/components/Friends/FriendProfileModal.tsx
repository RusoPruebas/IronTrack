import React, { useEffect, useMemo, useState } from 'react';
import { X, Swords, UserMinus, Loader2, CopyPlus, Check } from 'lucide-react';
import { storage } from '../../utils/storage';
import { SharedRoutine } from '../../utils/friendsApi';
import { buildPublicStats, FriendProfile, friendsApi, FriendsError, PublicUser, timeAgo } from '../../utils/friendsApi';
import { ExerciseRank, rankValueText } from '../../utils/exerciseRanks';
import { TIER_CONFIG } from '../../utils/ranks';
import { Avatar, ErrorBox, FeedCard, OverallChip } from './shared';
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

const Cell: React.FC<{ r?: ExerciseRank; win: boolean; align: 'left' | 'right' }> = ({ r, win, align }) => {
  if (!r) return <div className={`text-[11px] text-neutral-600 ${align === 'right' ? 'text-right' : ''}`}>—</div>;
  const cfg = r.tier ? TIER_CONFIG[r.tier] : null;
  return (
    <div className={`min-w-0 ${align === 'right' ? 'text-right' : ''}`}>
      {cfg && (
        <p className={`text-[11px] font-bold ${cfg.textColor}`}>
          {cfg.badge} {cfg.name.split(' ')[0]}
        </p>
      )}
      <p className={`text-[11px] font-mono ${win ? 'text-amber-300 font-bold' : 'text-neutral-400'}`}>{rankValueText(r)}</p>
    </div>
  );
};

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

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-neutral-950 border border-neutral-800 rounded-t-3xl sm:rounded-3xl p-4 space-y-4"
        style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
      >
        <div className="flex items-start gap-3">
          <Avatar user={friend} size="lg" />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-black text-white truncate">{friend.display_name}</h2>
            <p className="text-xs text-neutral-500">
              @{friend.username}
              {friend.summary?.lastWorkoutAt ? ` · entrenó ${timeAgo(friend.summary.lastWorkoutAt)}` : ''}
            </p>
            <OverallChip user={profile || friend} />
          </div>
          <button onClick={onClose} className="p-2 rounded-xl bg-neutral-900 text-neutral-400" aria-label="Cerrar">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onChallenge(friend)}
            className="py-3 rounded-2xl bg-amber-400 text-neutral-950 text-sm font-black flex items-center justify-center gap-2"
          >
            <Swords className="w-4 h-4" /> Retar a duelo
          </button>
          {confirmRemove ? (
            <button
              onClick={remove}
              disabled={busy}
              className="py-3 rounded-2xl bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-2"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}¿Seguro? Eliminar
            </button>
          ) : (
            <button
              onClick={() => setConfirmRemove(true)}
              className="py-3 rounded-2xl bg-neutral-900 border border-neutral-800 text-neutral-400 text-xs font-bold flex items-center justify-center gap-2"
            >
              <UserMinus className="w-4 h-4" /> Eliminar amigo
            </button>
          )}
        </div>

        <ErrorBox msg={error} />

        {!profile && !error && (
          <div className="py-10 flex justify-center">
            <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
          </div>
        )}

        {profile && (
          <>
            {/* Marcador */}
            <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-2xl space-y-3">
              <div className="grid grid-cols-3 items-center text-center">
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-neutral-500 font-bold">Tú</p>
                  <p className="text-2xl font-black text-white">{myOverall ? myOverall.score.toFixed(1).replace('.', ',') : '—'}</p>
                  <p className="text-[11px] text-neutral-400">{myOverall ? `${myOverall.badge} ${myOverall.tierName.split(' ')[0]}` : 'Sin rango'}</p>
                </div>
                <p className="text-xs font-bold text-neutral-500">Rango general</p>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-neutral-500 font-bold truncate">{friend.display_name}</p>
                  <p className="text-2xl font-black text-white">
                    {theirOverall ? theirOverall.score.toFixed(1).replace('.', ',') : '—'}
                  </p>
                  <p className="text-[11px] text-neutral-400">
                    {theirOverall ? `${theirOverall.badge} ${theirOverall.tierName.split(' ')[0]}` : 'Sin rango'}
                  </p>
                </div>
              </div>
              {common.length > 0 ? (
                <p className="text-xs text-center text-neutral-300">
                  En los <b>{common.length}</b> ejercicios que hacéis los dos: ganas en{' '}
                  <b className="text-amber-300">{wins}</b>, pierdes en <b className="text-rose-300">{losses}</b>
                  {ties > 0 ? `, empate en ${ties}` : ''}.
                </p>
              ) : (
                <p className="text-xs text-center text-neutral-500">Aún no tenéis ejercicios en común para comparar.</p>
              )}
            </div>

            {/* Comparación por ejercicio */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Cara a cara</h3>
                <button
                  onClick={() => setOnlyCommon((v) => !v)}
                  className="text-[11px] font-bold text-amber-400"
                >
                  {onlyCommon ? `Ver todos (${rows.length})` : 'Solo en común'}
                </button>
              </div>
              {shown.length === 0 ? (
                <p className="text-xs text-neutral-500">Nada que mostrar todavía.</p>
              ) : (
                <div className="bg-neutral-900 border border-neutral-800 rounded-2xl divide-y divide-neutral-800/80">
                  {shown.map((r) => (
                    <div key={r.id} className="p-3 space-y-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{r.name}</p>
                        <KindChip kind={r.kind} />
                      </div>
                      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                        <Cell r={r.a} win={r.outcome === 1} align="left" />
                        <span className="text-[10px] font-black text-neutral-600">
                          {r.outcome === 1 ? '◀' : r.outcome === -1 ? '▶' : r.outcome === 0 ? '=' : ''}
                        </span>
                        <Cell r={r.b} win={r.outcome === -1} align="right" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-[10px] text-neutral-500">
                Izquierda tú, derecha {friend.display_name}. Con rango se compara el nivel según el peso corporal de cada
                uno; en máquinas, los kg (1RM estimado).
              </p>
            </div>

            {/* Sus rutinas */}
            {(profile.routines?.length || 0) > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-white">Sus rutinas</h3>
                {profile.routines!.map((r) => (
                  <div key={r.id} className="p-3 bg-neutral-900 border border-neutral-800 rounded-2xl space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: r.color || '#f59e0b' }} />
                          <span className="truncate">{r.title}</span>
                        </p>
                        <p className="text-[11px] text-neutral-500">{r.exercises.length} ejercicios</p>
                      </div>
                      <button
                        onClick={() => copyRoutine(r)}
                        disabled={!!copied[r.id]}
                        className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                          copied[r.id] ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-400 text-neutral-950'
                        }`}
                      >
                        {copied[r.id] ? <Check className="w-4 h-4" /> : <CopyPlus className="w-4 h-4" />}
                        {copied[r.id] ? 'Copiada' : 'Copiar'}
                      </button>
                    </div>
                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      {r.exercises
                        .map((e) => `${e.targetSets}× ${exName(e.exerciseId) || 'Ejercicio personalizado'}`)
                        .join(' · ')}
                    </p>
                    {copied[r.id] && <p className="text-[11px] text-emerald-300">{copied[r.id]}. Pon tus pesos al empezar.</p>}
                  </div>
                ))}
              </div>
            )}

            {/* Últimos entrenos */}
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-white">Últimos entrenos</h3>
              {profile.workouts.length === 0 ? (
                <p className="text-xs text-neutral-500">Todavía no ha compartido entrenos.</p>
              ) : (
                profile.workouts.slice(0, 8).map((w) => <FeedCard key={w.workout_id} w={w} showUser={false} ownerId={friend.id} />)
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
