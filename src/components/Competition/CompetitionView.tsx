import React, { useState, useEffect, useRef } from 'react';
import { Swords, Users, Trophy, Copy, Check, RotateCcw, LogOut, Minus, Plus } from 'lucide-react';
import { Avatar, ReactionIcon } from '../Friends/shared';
import { useMe } from '../Friends/friendsStore';
import { Sheet } from '../ui/Sheet';
import { haptics } from '../../utils/haptics';
import confetti from 'canvas-confetti';
import { competitionService } from '../../utils/competitionService';
import { CompetitionRoom, Participant } from '../../types/competition';
import { sound } from '../../utils/sound';
import { NumericInput } from '../common/NumericInput';

const fmtKg = (n: number) => Math.round(n).toLocaleString('es-ES');

/** Iniciales para mostrar a cada participante (en vez de emojis) */
const initialsFor = (name: string) =>
  (name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || '?';

const person = (name: string) => ({ display_name: name || '?', username: name || '?' });
const KNOWN = ['🔥', '💪', '🏆'];

interface FloatingReaction {
  id: string;
  emoji: string;
  senderName: string;
}

export const CompetitionView: React.FC = () => {
  const me = useMe();
  const [userName, setUserName] = useState<string>(() => me?.display_name || competitionService.getUserName());
  const userAvatar = initialsFor(userName);
  const [confirm, setConfirm] = useState<'reset' | 'leave' | null>(null);
  const [roomCodeInput, setRoomCodeInput] = useState<string>('');
  const [room, setRoom] = useState<CompetitionRoom | null>(() => competitionService.getCurrentRoom());
  const [isConnected, setIsConnected] = useState<boolean>(() => competitionService.isConnected());
  const [copiedCode, setCopiedCode] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [isJoiningRoom, setIsJoiningRoom] = useState(false);
  const [duelError, setDuelError] = useState<string | null>(null);

  // Quick Set Logger state inside duel
  const [quickExercise, setQuickExercise] = useState('Press de Banca');
  const [quickWeight, setQuickWeight] = useState(60);
  const [quickReps, setQuickReps] = useState(10);

  const userId = competitionService.getUserId();
  const logsContainerRef = useRef<HTMLDivElement>(null);

  // Auto-join from URL parameter ?duel=ROOM_CODE
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const duelFromUrl = params.get('duel');
    if (duelFromUrl && !room) {
      setRoomCodeInput(duelFromUrl.toUpperCase());
      handleJoinRoom(duelFromUrl.toUpperCase());
    }
  }, []);

  // Listen to WebSocket updates & reactions
  useEffect(() => {
    const unsubRoom = competitionService.onRoomUpdate((updated) => {
      setRoom({ ...updated });
    });

    const unsubConn = competitionService.onConnectionChange((connected) => {
      setIsConnected(connected);
    });

    const unsubReaction = competitionService.onReaction((data) => {
      sound.playTick();
      const reactionId = `react_${Date.now()}_${Math.random()}`;
      setFloatingReactions((prev) => [
        ...prev.slice(-8),
        { id: reactionId, emoji: data.emoji, senderName: data.userName },
      ]);
      setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((r) => r.id !== reactionId));
      }, 2500);
    });

    return () => {
      unsubRoom();
      unsubConn();
      unsubReaction();
    };
  }, []);

  // Auto-scroll activity feed
  useEffect(() => {
    if (logsContainerRef.current) {
      logsContainerRef.current.scrollTop = 0;
    }
  }, [room?.logs]);

  // Handle creating room
  const handleCreateRoom = async (mode: 'tonnage' | 'reps' | 'freestyle' = 'tonnage') => {
    setIsCreatingRoom(true);
    setDuelError(null);
    try {
      competitionService.setUserName(userName);
      competitionService.setUserAvatar(userAvatar);
      const code = await competitionService.createRoom(mode);
      setRoomCodeInput(code);
      sound.playVictory();
    } catch (err: any) {
      setDuelError(err?.message || 'No se pudo crear la sala.');
    } finally {
      setIsCreatingRoom(false);
    }
  };

  // Handle joining room
  const handleJoinRoom = async (codeToJoin?: string) => {
    const targetCode = (codeToJoin || roomCodeInput).toUpperCase().trim();
    if (!targetCode || isJoiningRoom) return;
    setIsJoiningRoom(true);
    setDuelError(null);
    try {
      competitionService.setUserName(userName);
      competitionService.setUserAvatar(userAvatar);
      const ok = await competitionService.joinRoom(targetCode, userName, userAvatar);
      if (ok) {
        sound.playVictory();
      } else {
        setDuelError(competitionService.getLastError() || 'No se pudo entrar en la sala.');
      }
    } finally {
      setIsJoiningRoom(false);
    }
  };

  // Copy code or share link
  const handleCopyCode = () => {
    if (!room) return;
    const shareUrl = competitionService.getShareText(room.code);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl).then(() => {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      });
    }
  };

  // Log quick set in the arena
  const handleLogQuickSet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickExercise || quickReps <= 0) return;
    competitionService.logSet(quickExercise, quickWeight, quickReps);
    sound.playTap();
    haptics.success();
  };

  // Send reaction emoji
  const handleSendReaction = (emoji: string) => {
    competitionService.sendReaction(emoji);
    sound.playTick();
    haptics.tap();
  };

  // Finish duel
  const handleFinishDuel = () => {
    competitionService.finishWorkout();
    confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.6 },
    });
    sound.playVictory();
  };

  // Reset scoreboard
  const handleResetDuel = () => {
    competitionService.resetDuel();
    setConfirm(null);
  };

  // Leave duel
  const handleLeaveDuel = () => {
    competitionService.leaveRoom();
    setRoom(null);
    setConfirm(null);
  };

  const popularExercises = [
    'Press de Banca',
    'Sentadilla Trasera',
    'Peso Muerto Convencional',
    'Dominadas',
    'Press Militar',
    'Remo con Barra',
    'Fondos en Paralelas',
    'Curl con Barra',
    'Prensa de Piernas',
    'Elevaciones Laterales',
  ];

  // Derived duel metrics
  const participantsList = room ? Object.values(room.participants) : [];
  const myParticipant: Participant | undefined = room?.participants[userId];
  const rivalsList = participantsList.filter((p) => p.id !== userId);
  const primaryRival: Participant | undefined = rivalsList[0];

  const myVolume = myParticipant?.totalVolumeKg || 0;
  const rivalVolume = primaryRival?.totalVolumeKg || 0;
  const totalVolumeInMatch = myVolume + rivalVolume;
  const myPercentage = totalVolumeInMatch > 0 ? Math.round((myVolume / totalVolumeInMatch) * 100) : 50;
  const rivalPercentage = 100 - myPercentage;

  const isWinning = myVolume > rivalVolume;
  const isTied = myVolume === rivalVolume && totalVolumeInMatch > 0;

  const status = (p?: Participant) =>
    !p ? '' : p.isFinished ? 'Ha terminado' : p.isResting ? 'Descansando' : p.connected === false ? 'Desconectado' : 'Entrenando';
  const field = 'w-full h-12 bg-neutral-950 border border-neutral-700 focus:border-amber-400 rounded-xl px-3.5 text-[15px] text-white placeholder-neutral-500 outline-none';
  const stepBtn = 'w-11 h-12 shrink-0 rounded-xl bg-neutral-800 text-white flex items-center justify-center active:bg-neutral-700';

  return (
    <div className="space-y-5 relative max-w-2xl mx-auto">
      {/* Ánimos recibidos */}
      <div className="fixed right-4 z-50 pointer-events-none flex flex-col gap-2" style={{ top: 'calc(5rem + env(safe-area-inset-top))' }}>
        {floatingReactions.map((r) => (
          <div key={r.id} className="animate-pop flex items-center gap-2 bg-neutral-800 border border-neutral-700 pl-2 pr-3 py-1.5 rounded-full shadow-2xl">
            <span className="w-7 h-7 rounded-full bg-amber-400 text-neutral-950 flex items-center justify-center">
              {KNOWN.includes(r.emoji) ? <ReactionIcon emoji={r.emoji} size={15} /> : <span className="text-sm">{r.emoji}</span>}
            </span>
            <span className="text-xs font-semibold text-white">{r.senderName}</span>
          </div>
        ))}
      </div>

      {!room ? (
        <div className="space-y-5">
          <div className="space-y-1.5 pt-1">
            <h1 className="screen-title">Duelo en vivo</h1>
            <p className="text-sm leading-5 text-neutral-400">
              Entrenad a la vez, cada uno en su móvil: cada serie suma kilos al marcador en directo.
            </p>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-neutral-400">Tu nombre en el duelo</span>
            <div className="flex items-center gap-3">
              <Avatar user={person(userName)} size="md" />
              <input
                type="text"
                maxLength={20}
                value={userName}
                onChange={(e) => {
                  setUserName(e.target.value);
                  competitionService.setUserName(e.target.value);
                  competitionService.setUserAvatar(initialsFor(e.target.value));
                }}
                className={field}
                placeholder="Tu nombre"
              />
            </div>
          </label>

          {duelError && <div className="p-3 rounded-xl bg-[#3A1416] text-[#F27A73] text-[13px]">{duelError}</div>}

          <section className="bg-neutral-900 rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-amber-950 text-amber-400 flex items-center justify-center shrink-0">
                <Swords className="w-5 h-5" />
              </span>
              <div>
                <p className="text-[15px] font-semibold text-white">Crear sala</p>
                <p className="text-[13px] text-neutral-400">Te damos un código para pasárselo a tu amigo</p>
              </div>
            </div>
            <button
              onClick={() => handleCreateRoom('tonnage')}
              disabled={isCreatingRoom || !userName.trim()}
              className="w-full h-12 rounded-[14px] bg-amber-400 text-neutral-950 text-[15px] font-bold disabled:opacity-40"
            >
              {isCreatingRoom ? 'Creando…' : 'Crear sala de duelo'}
            </button>
          </section>

          <section className="bg-neutral-900 rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-[#0F2233] text-[#8FB4FF] flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </span>
              <div>
                <p className="text-[15px] font-semibold text-white">Unirme con código</p>
                <p className="text-[13px] text-neutral-400">El que te haya pasado tu amigo, p. ej. IRON-482</p>
              </div>
            </div>
            <input
              type="text"
              value={roomCodeInput}
              onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
              placeholder="IRON-000"
              aria-label="Código de la sala"
              className={`${field} text-center font-mono text-lg tracking-widest`}
            />
            <button
              onClick={() => handleJoinRoom()}
              disabled={!roomCodeInput.trim() || isJoiningRoom || !userName.trim()}
              className="w-full h-12 rounded-[14px] bg-neutral-800 text-white text-[15px] font-semibold disabled:opacity-40"
            >
              {isJoiningRoom ? 'Entrando…' : 'Entrar al duelo'}
            </button>
          </section>
        </div>
      ) : (
        <div className="space-y-4 animate-screen">
          {/* Cabecera de la sala */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[#3FB68B]">
                <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-[#3FB68B] animate-pulse' : 'bg-neutral-500'}`} />
                {isConnected ? 'En directo' : 'Reconectando…'}
              </p>
              <button onClick={handleCopyCode} className="flex items-center gap-2 text-left">
                <span className="font-mono text-[28px] leading-8 font-bold tracking-wider text-white">{room.code}</span>
                <span className={`text-[13px] font-semibold flex items-center gap-1 ${copiedCode ? 'text-[#3FB68B]' : 'text-amber-400'}`}>
                  {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copiedCode ? 'Copiado' : 'Invitar'}
                </span>
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button onClick={() => setConfirm('reset')} aria-label="Reiniciar marcador" className="w-10 h-10 rounded-xl bg-neutral-900 text-neutral-300 flex items-center justify-center">
                <RotateCcw className="w-[18px] h-[18px]" />
              </button>
              <button onClick={() => setConfirm('leave')} aria-label="Salir del duelo" className="w-10 h-10 rounded-xl bg-[#3A1416] text-[#F27A73] flex items-center justify-center">
                <LogOut className="w-[18px] h-[18px]" />
              </button>
            </div>
          </div>

          {/* Marcador */}
          <section className="bg-neutral-900 rounded-2xl p-4 space-y-4">
            <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
              <div className="min-w-0 space-y-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Avatar user={person(myParticipant?.name || userName)} size="sm" ring={isWinning} />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-white truncate">Tú</span>
                    <span className="block text-[11px] text-neutral-500">{status(myParticipant)}</span>
                  </span>
                </div>
                <p className="font-mono text-[30px] leading-8 font-bold text-white tnum">
                  {fmtKg(myVolume)}
                  <span className="text-sm font-sans font-normal text-neutral-500"> kg</span>
                </p>
                <p className="text-xs text-neutral-500">
                  {myParticipant?.totalSets || 0} series · {myParticipant?.totalReps || 0} reps
                </p>
              </div>
              <span className="mt-8 text-xs font-bold text-neutral-600">VS</span>
              <div className="min-w-0 space-y-2 text-right">
                {primaryRival ? (
                  <>
                    <div className="flex items-center justify-end gap-2 min-w-0">
                      <span className="min-w-0">
                        <span className="block text-[13px] font-semibold text-white truncate">{primaryRival.name}</span>
                        <span className="block text-[11px] text-neutral-500">{status(primaryRival)}</span>
                      </span>
                      <Avatar user={person(primaryRival.name)} size="sm" ring={rivalVolume > myVolume} />
                    </div>
                    <p className="font-mono text-[30px] leading-8 font-bold text-white tnum">
                      {fmtKg(rivalVolume)}
                      <span className="text-sm font-sans font-normal text-neutral-500"> kg</span>
                    </p>
                    <p className="text-xs text-neutral-500">
                      {primaryRival.totalSets} series · {primaryRival.totalReps} reps
                    </p>
                  </>
                ) : (
                  <div className="pt-1 space-y-1">
                    <p className="text-[13px] font-semibold text-neutral-300">Esperando rival…</p>
                    <p className="text-xs text-neutral-500">
                      Pásale el código <span className="font-mono text-amber-400">{room.code}</span>
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="h-2.5 rounded-full overflow-hidden flex bg-neutral-800">
                <div className="h-full bg-amber-400 transition-all duration-500" style={{ width: `${primaryRival ? myPercentage : 100}%` }} />
                {primaryRival && <div className="h-full bg-[#8FB4FF] transition-all duration-500" style={{ width: `${rivalPercentage}%` }} />}
              </div>
              <p className="text-center text-xs font-semibold">
                {totalVolumeInMatch === 0 ? (
                  <span className="text-neutral-500">Aún no hay series</span>
                ) : isTied ? (
                  <span className="text-neutral-300">Empate</span>
                ) : isWinning ? (
                  <span className="text-amber-400">Vas ganando por {fmtKg(myVolume - rivalVolume)} kg</span>
                ) : (
                  <span className="text-[#8FB4FF]">Te saca {fmtKg(rivalVolume - myVolume)} kg</span>
                )}
              </p>
            </div>

            {primaryRival && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[13px] text-neutral-400">Mandar ánimo</span>
                <div className="flex gap-1.5">
                  {KNOWN.map((emoji) => (
                    <button
                      key={emoji}
                      onClick={() => handleSendReaction(emoji)}
                      aria-label={`Mandar ${emoji}`}
                      className="w-11 h-11 rounded-xl bg-neutral-800 text-amber-400 flex items-center justify-center active:scale-110 transition"
                    >
                      <ReactionIcon emoji={emoji} size={20} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Sumar serie */}
          <form onSubmit={handleLogQuickSet} className="bg-neutral-900 rounded-2xl p-4 space-y-3">
            <h2 className="text-[17px] font-semibold text-white">Sumar serie</h2>
            <select value={quickExercise} onChange={(e) => setQuickExercise(e.target.value)} aria-label="Ejercicio" className={field}>
              {popularExercises.map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <span className="text-[13px] font-medium text-neutral-400">Kg</span>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => setQuickWeight((w) => Math.max(0, w - 2.5))} aria-label="Menos peso" className={stepBtn}>
                    <Minus className="w-4 h-4" />
                  </button>
                  <NumericInput
                    decimal
                    min={0}
                    max={1000}
                    fallback={0}
                    value={quickWeight}
                    onChange={setQuickWeight}
                    ariaLabel="Peso en kg"
                    className="flex-1 min-w-0 h-12 rounded-xl bg-neutral-800 border border-transparent focus:border-amber-400 text-center font-mono text-lg font-semibold text-white outline-none"
                  />
                  <button type="button" onClick={() => setQuickWeight((w) => w + 2.5)} aria-label="Más peso" className={stepBtn}>
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <span className="text-[13px] font-medium text-neutral-400">Reps</span>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => setQuickReps((r) => Math.max(1, r - 1))} aria-label="Menos repeticiones" className={stepBtn}>
                    <Minus className="w-4 h-4" />
                  </button>
                  <NumericInput
                    min={1}
                    max={200}
                    fallback={1}
                    value={quickReps}
                    onChange={setQuickReps}
                    ariaLabel="Repeticiones"
                    className="flex-1 min-w-0 h-12 rounded-xl bg-neutral-800 border border-transparent focus:border-amber-400 text-center font-mono text-lg font-semibold text-white outline-none"
                  />
                  <button type="button" onClick={() => setQuickReps((r) => r + 1)} aria-label="Más repeticiones" className={stepBtn}>
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-[1fr_auto] gap-2 pt-1">
              <button type="submit" className="h-12 rounded-[14px] bg-amber-400 text-neutral-950 text-[15px] font-bold truncate px-3">
                Sumar +{fmtKg(quickWeight * quickReps)} kg
              </button>
              <button
                type="button"
                onClick={handleFinishDuel}
                className="h-12 px-4 rounded-[14px] bg-neutral-800 text-white text-sm font-semibold flex items-center gap-1.5"
              >
                <Trophy className="w-4 h-4 text-amber-400" />
                Terminar
              </button>
            </div>
          </form>

          {/* Actividad */}
          <section className="space-y-2">
            <h2 className="section-label px-1">Actividad</h2>
            <div ref={logsContainerRef} className="max-h-64 overflow-y-auto bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
              {room.logs.length === 0 ? (
                <p className="px-4 py-6 text-center text-[13px] text-neutral-500">Aún no hay series. ¡Mete la primera!</p>
              ) : (
                room.logs.map((log) => (
                  <div key={log.id} className="px-4 py-2.5 flex items-start gap-3">
                    <Avatar user={person(log.userName)} size="xs" />
                    <p className="flex-1 min-w-0 text-[13px] leading-5 text-neutral-300">
                      <b className="font-semibold text-white">{log.userName}</b> {log.message}
                    </p>
                    <span className="shrink-0 text-[11px] font-mono text-neutral-500">
                      {new Date(log.timestamp).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      <Sheet
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === 'reset' ? '¿Reiniciar el marcador?' : '¿Salir del duelo?'}
        subtitle={confirm === 'reset' ? 'Los dos volvéis a 0 kg para empezar otra ronda.' : 'Podrás volver a entrar con el mismo código.'}
      >
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setConfirm(null)} className="h-12 rounded-xl bg-neutral-800 text-white text-sm font-semibold">
            Cancelar
          </button>
          <button
            onClick={confirm === 'reset' ? handleResetDuel : handleLeaveDuel}
            className="h-12 rounded-xl bg-[#E5484D] text-white text-sm font-bold"
          >
            {confirm === 'reset' ? 'Reiniciar' : 'Salir'}
          </button>
        </div>
      </Sheet>
    </div>
  );
};
