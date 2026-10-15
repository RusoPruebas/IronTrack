import React, { useState, useEffect, useRef } from 'react';
import {
  Swords,
  Users,
  Flame,
  Trophy,
  Copy,
  Check,
  Play,
  RotateCcw,
  Sparkles,
  Zap,
  ArrowRight,
  Wifi,
  WifiOff,
  Dumbbell,
  Timer,
  Clock,
  Share2,
  LogOut,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { competitionService } from '../../utils/competitionService';
import { CompetitionRoom, Participant } from '../../types/competition';
import { sound } from '../../utils/sound';
import { storage } from '../../utils/storage';
import { NumericInput } from '../common/NumericInput';

const fmtKg = (n: number) => Math.round(n).toLocaleString('es-ES');

interface FloatingReaction {
  id: string;
  emoji: string;
  senderName: string;
}

export const CompetitionView: React.FC = () => {
  const [userName, setUserName] = useState<string>(() => competitionService.getUserName());
  const [userAvatar, setUserAvatar] = useState<string>(() => competitionService.getUserAvatar());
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
  };

  // Send reaction emoji
  const handleSendReaction = (emoji: string) => {
    competitionService.sendReaction(emoji);
    sound.playTick();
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
    if (confirm('¿Reiniciar el marcador del duelo para empezar una nueva sesión?')) {
      competitionService.resetDuel();
    }
  };

  // Leave duel
  const handleLeaveDuel = () => {
    if (confirm('¿Salir de la sala de duelo?')) {
      competitionService.leaveRoom();
      setRoom(null);
    }
  };

  const avatars = ['🦍', '🦁', '⚡', '🥋', '🏆', '🔥', '🥊', '🐺', '🦾', '🦅'];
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

  return (
    <div className="space-y-5 pb-24 relative">
      {/* Floating Reactions overlay */}
      <div className="fixed top-20 right-6 z-50 pointer-events-none flex flex-col gap-2">
        {floatingReactions.map((r) => (
          <div
            key={r.id}
            className="animate-in slide-in-from-bottom-4 fade-in duration-300 flex items-center gap-2 bg-neutral-900/90 backdrop-blur-md border border-neutral-700/80 px-3 py-1.5 rounded-full shadow-2xl"
          >
            <span className="text-2xl animate-bounce">{r.emoji}</span>
            <span className="text-xs font-bold text-white">{r.senderName}</span>
          </div>
        ))}
      </div>

      {/* Screen 1: Lobby / Create or Join Room */}
      {!room ? (
        <div className="max-w-2xl mx-auto space-y-6">
          {/* Hero Banner */}
          <div className="p-6 bg-gradient-to-br from-amber-500/20 via-neutral-900 to-neutral-950 border border-amber-500/30 rounded-3xl relative overflow-hidden space-y-3">
            <div className="flex items-center gap-2">
              <span className="p-2 bg-amber-400 text-neutral-950 rounded-2xl font-black text-sm">
                <Swords className="w-5 h-5" />
              </span>
              <span className="text-[11px] font-mono uppercase tracking-wider text-amber-400 font-bold bg-amber-400/10 px-3 py-1 rounded-full border border-amber-400/20">
                Multijugador en Tiempo Real
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Duelo de Gimnasio Online
            </h1>
            <p className="text-xs sm:text-sm text-neutral-300 max-w-lg leading-relaxed">
              Compite en directo con un amigo o compañero de entrenamiento. Conecta tus levantamientos segundo a segundo: cada serie y repetición suma kilos al marcador en tiempo real.
            </p>
          </div>

          {/* Profile Card (Name & Avatar) */}
          <div className="p-5 bg-neutral-900/90 border border-neutral-800 rounded-3xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-400" />
                Tu Perfil de Duelo
              </h2>
              <span className="text-[11px] font-mono text-neutral-400">
                Se verá en la pantalla del rival
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="w-full sm:w-2/3">
                <label className="text-[11px] font-medium text-neutral-400 block mb-1">
                  Tu Apodo o Nombre
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={userName}
                  onChange={(e) => {
                    setUserName(e.target.value);
                    competitionService.setUserName(e.target.value);
                  }}
                  className="w-full px-4 py-2.5 bg-neutral-950 border border-neutral-700 focus:border-amber-400 rounded-2xl text-sm font-bold text-white outline-none"
                  placeholder="Ej: David, Alex Beast, etc."
                />
              </div>

              <div className="w-full sm:w-1/3">
                <label className="text-[11px] font-medium text-neutral-400 block mb-1">
                  Avatar
                </label>
                <div className="flex items-center gap-1.5 overflow-x-auto py-1">
                  {avatars.map((av) => (
                    <button
                      key={av}
                      type="button"
                      onClick={() => {
                        setUserAvatar(av);
                        competitionService.setUserAvatar(av);
                      }}
                      className={`w-9 h-9 rounded-xl text-lg flex items-center justify-center shrink-0 transition ${
                        userAvatar === av
                          ? 'bg-amber-400 scale-110 shadow-lg'
                          : 'bg-neutral-800 hover:bg-neutral-700'
                      }`}
                    >
                      {av}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {duelError && (
            <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-2xl text-xs text-red-300 font-semibold">
              {duelError}
            </div>
          )}

          {/* Action Cards: Create or Join */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Card 1: Create Room */}
            <div className="p-5 bg-neutral-900/90 border border-neutral-800 rounded-3xl space-y-4 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-2xl bg-amber-400/10 text-amber-400 flex items-center justify-center font-bold">
                  <Flame className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-white">Crear Nueva Sala</h3>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Genera una sala con código único y compártelo con tu compañero para competir en directo.
                </p>
              </div>

              <div className="space-y-2 pt-2">
                <button
                  onClick={() => handleCreateRoom('tonnage')}
                  disabled={isCreatingRoom}
                  className="w-full py-3 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-black text-xs uppercase tracking-wider rounded-2xl shadow-lg shadow-amber-400/20 active:scale-[0.98] transition flex items-center justify-center gap-2"
                >
                  <Swords className="w-4 h-4 stroke-[2.5]" />
                  <span>{isCreatingRoom ? 'Creando...' : 'Crear Sala de Duelo'}</span>
                </button>
              </div>
            </div>

            {/* Card 2: Join Room with Code */}
            <div className="p-5 bg-neutral-900/90 border border-neutral-800 rounded-3xl space-y-4 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-2xl bg-blue-500/10 text-blue-400 flex items-center justify-center font-bold">
                  <Users className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-white">Unirse a una Sala</h3>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Introduce el código que te ha pasado tu amigo (ej: <code>IRON-482</code>) para entrar al combate.
                </p>
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                  placeholder="CÓDIGO (Ej: IRON-294)"
                  className="w-full px-4 py-2.5 bg-neutral-950 border border-neutral-700 focus:border-amber-400 rounded-2xl text-center font-mono font-black text-sm tracking-widest text-white outline-none placeholder:text-neutral-600"
                />
                <button
                  onClick={() => handleJoinRoom()}
                  disabled={!roomCodeInput.trim() || isJoiningRoom}
                  className="w-full py-3 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 text-white font-bold text-xs uppercase tracking-wider rounded-2xl transition flex items-center justify-center gap-2"
                >
                  <span>{isJoiningRoom ? 'Entrando...' : 'Entrar al Duelo'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Screen 2: Active Duel Arena */
        <div className="space-y-5 animate-in fade-in duration-200">
          {/* Room Header & Share Bar */}
          <div className="p-4 bg-neutral-900/95 border border-neutral-800 rounded-3xl flex flex-wrap items-center justify-between gap-3 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-400/10 text-amber-400 flex items-center justify-center">
                <Swords className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-full border border-amber-400/20">
                    SALA DE DUELO
                  </span>
                  <span className="flex items-center gap-1 text-[11px] font-mono text-emerald-400 font-semibold">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    En Vivo
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-lg font-black font-mono tracking-widest text-white">
                    {room.code}
                  </span>
                  <button
                    onClick={handleCopyCode}
                    className="p-1.5 text-neutral-400 hover:text-white bg-neutral-800 hover:bg-neutral-700 rounded-xl transition flex items-center gap-1 text-xs"
                    title="Copiar enlace del duelo"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-[11px] text-emerald-400 font-bold">¡Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span className="text-[11px]">Invitar</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Room Actions */}
            <div className="flex items-center gap-2">
              <button
                onClick={handleResetDuel}
                className="p-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white rounded-2xl transition text-xs font-bold flex items-center gap-1.5"
                title="Reiniciar marcador a 0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reiniciar</span>
              </button>
              <button
                onClick={handleLeaveDuel}
                className="p-2.5 bg-rose-500/10 hover:bg-rose-500 hover:text-white text-rose-400 border border-rose-500/20 rounded-2xl transition text-xs font-bold flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Salir</span>
              </button>
            </div>
          </div>

          {/* Live Duel Comparison Scoreboard */}
          <div className="p-3 sm:p-5 bg-gradient-to-b from-neutral-900 to-neutral-950 border border-neutral-800 rounded-3xl space-y-4 sm:space-y-5 shadow-2xl relative overflow-hidden">
            {/* VS Badge */}
            <div className="absolute top-2 left-1/2 -translate-x-1/2 z-10">
              <div className="w-9 h-9 rounded-2xl bg-neutral-950 border border-amber-500/40 text-amber-400 font-black text-sm flex items-center justify-center shadow-2xl">
                VS
              </div>
            </div>

            {/* Two Competitors Cards */}
            <div className="grid grid-cols-2 gap-2 sm:gap-6 pt-7">
              {/* Left: You */}
              <div
                className={`min-w-0 p-3 sm:p-5 rounded-3xl border transition relative ${
                  isWinning
                    ? 'bg-amber-400/10 border-amber-500/50 shadow-lg shadow-amber-400/10'
                    : 'bg-neutral-900/80 border-neutral-800'
                }`}
              >
                <div className="flex items-center gap-2 mb-3 min-w-0">
                  <span className="text-2xl sm:text-3xl shrink-0">{myParticipant?.avatar || userAvatar}</span>
                  <div className="overflow-hidden min-w-0">
                    <span className="text-xs sm:text-sm font-bold text-white block truncate">
                      {myParticipant?.name || userName} (Tú)
                    </span>
                    <span className="text-[10px] font-mono text-amber-400 font-semibold uppercase">
                      {myParticipant?.isFinished
                        ? 'Finalizado 🏆'
                        : myParticipant?.isResting
                        ? 'Descansando ⏳'
                        : 'En Activo 🔥'}
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] sm:text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
                    Tonelaje
                  </span>
                  <div className="text-[clamp(1.1rem,5.5vw,2.25rem)] leading-tight font-black font-mono tracking-tight text-white tabular-nums break-all">
                    {fmtKg(myVolume)}
                    <span className="text-xs sm:text-sm font-sans font-normal text-amber-400 ml-1">kg</span>
                  </div>
                  <div className="text-[11px] sm:text-xs font-mono text-neutral-400 flex flex-wrap items-center gap-x-2 pt-1">
                    <span>{myParticipant?.totalSets || 0} series</span>
                    <span>·</span>
                    <span>{myParticipant?.totalReps || 0} repes</span>
                  </div>
                </div>

                {/* Status indicator */}
                {isWinning && totalVolumeInMatch > 0 && (
                  <div className="mt-3 inline-flex max-w-full items-center gap-1 px-2 py-1 rounded-xl bg-amber-400 text-neutral-950 font-black text-[10px] uppercase shadow">
                    <Trophy className="w-3 h-3 fill-current shrink-0" />
                    <span className="truncate">+{fmtKg(myVolume - rivalVolume)} kg</span>
                  </div>
                )}
              </div>

              {/* Right: Rival */}
              <div
                className={`min-w-0 p-3 sm:p-5 rounded-3xl border transition relative text-right ${
                  !isWinning && rivalVolume > myVolume
                    ? 'bg-blue-500/10 border-blue-500/50 shadow-lg shadow-blue-500/10'
                    : 'bg-neutral-900/80 border-neutral-800'
                }`}
              >
                {primaryRival ? (
                  <>
                    <div className="flex items-center justify-end gap-2 mb-3 min-w-0">
                      <div className="overflow-hidden min-w-0">
                        <span className="text-xs sm:text-sm font-bold text-white block truncate">
                          {primaryRival.name}
                        </span>
                        <span className="text-[10px] font-mono text-blue-400 font-semibold uppercase">
                          {primaryRival.isFinished
                            ? 'Finalizado 🏆'
                            : primaryRival.isResting
                            ? 'Descansando ⏳'
                            : primaryRival.connected
                            ? 'En Activo 🔥'
                            : 'Desconectado 💤'}
                        </span>
                      </div>
                      <span className="text-2xl sm:text-3xl shrink-0">{primaryRival.avatar}</span>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[10px] sm:text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
                        Tonelaje
                      </span>
                      <div className="text-[clamp(1.1rem,5.5vw,2.25rem)] leading-tight font-black font-mono tracking-tight text-white tabular-nums break-all">
                        {fmtKg(rivalVolume)}
                        <span className="text-xs sm:text-sm font-sans font-normal text-blue-400 ml-1">kg</span>
                      </div>
                      <div className="text-[11px] sm:text-xs font-mono text-neutral-400 flex flex-wrap items-center justify-end gap-x-2 pt-1">
                        <span>{primaryRival.totalSets} series</span>
                        <span>·</span>
                        <span>{primaryRival.totalReps} repes</span>
                      </div>
                    </div>

                    {!isWinning && rivalVolume > myVolume && (
                      <div className="mt-3 inline-flex max-w-full items-center gap-1 px-2 py-1 rounded-xl bg-blue-500 text-white font-black text-[10px] uppercase shadow">
                        <Trophy className="w-3 h-3 fill-current shrink-0" />
                        <span className="truncate">+{fmtKg(rivalVolume - myVolume)} kg</span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center py-6 text-center">
                    <div className="w-10 h-10 rounded-2xl bg-neutral-800/80 text-neutral-400 flex items-center justify-center mb-2 animate-pulse">
                      <Users className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-bold text-neutral-300">Esperando Rival...</span>
                    <p className="text-[10px] text-neutral-500 mt-1 max-w-[150px]">
                      Pásale el código <strong className="text-amber-400 font-mono">{room.code}</strong> a tu amigo
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Duel Progress Bar */}
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between text-xs font-mono font-bold text-neutral-400">
                <span className="text-amber-400">{myPercentage}% (Tú)</span>
                <span className="hidden sm:inline">Volumen Comparativo</span>
                <span className="text-blue-400">{primaryRival ? `${rivalPercentage}%` : '0%'}</span>
              </div>
              <div className="h-3.5 w-full bg-neutral-950 rounded-full overflow-hidden flex border border-neutral-800 p-0.5">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-amber-400 rounded-full transition-all duration-500"
                  style={{ width: `${myPercentage}%` }}
                />
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 rounded-full transition-all duration-500"
                  style={{ width: `${rivalPercentage}%` }}
                />
              </div>
            </div>

            {/* Live Interactive Reaction Buttons */}
            <div className="p-3 bg-neutral-950/80 border border-neutral-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-neutral-400 flex items-center gap-1.5 shrink-0">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Mandar ánimo
              </span>
              <div className="flex items-center justify-between sm:justify-end gap-1.5">
                {['🔥', '👊', '⚡', '🏆', '💪', '👏'].map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => handleSendReaction(emoji)}
                    className="w-9 h-9 rounded-xl bg-neutral-900 hover:bg-neutral-800 active:scale-125 text-lg flex items-center justify-center transition shadow-sm border border-neutral-800/80"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Quick Logging Set in Arena */}
          <div className="p-4 sm:p-5 bg-neutral-900/90 border border-neutral-800 rounded-3xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Dumbbell className="w-4 h-4 text-amber-400" />
                Sumar Serie al Duelo
              </h3>
              <span className="text-[11px] font-mono text-neutral-400">
                Suma kg automáticamente al marcador en vivo
              </span>
            </div>

            <form onSubmit={handleLogQuickSet} className="space-y-3">
              <div>
                <label className="text-[11px] font-medium text-neutral-400 block mb-1">
                  Ejercicio
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={quickExercise}
                    onChange={(e) => setQuickExercise(e.target.value)}
                    className="flex-1 px-3 py-2 bg-neutral-950 border border-neutral-800 focus:border-amber-400 rounded-xl text-xs font-bold text-white outline-none"
                  >
                    {popularExercises.map((ex) => (
                      <option key={ex} value={ex}>
                        {ex}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                <div className="min-w-0">
                  <label className="text-[11px] font-medium text-neutral-400 block mb-1">
                    Peso (kg)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setQuickWeight((w) => Math.max(0, w - 5))}
                      className="w-8 h-9 shrink-0 bg-neutral-950 hover:bg-neutral-800 text-white font-bold rounded-lg border border-neutral-800"
                    >
                      -
                    </button>
                    <NumericInput
                      decimal
                      min={0}
                      max={1000}
                      fallback={0}
                      value={quickWeight}
                      onChange={setQuickWeight}
                      className="flex-1 min-w-0 w-full h-9 bg-neutral-950 border border-neutral-800 focus:border-amber-400 rounded-xl text-center font-mono font-bold text-sm text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setQuickWeight((w) => w + 5)}
                      className="w-8 h-9 shrink-0 bg-neutral-950 hover:bg-neutral-800 text-white font-bold rounded-lg border border-neutral-800"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="min-w-0">
                  <label className="text-[11px] font-medium text-neutral-400 block mb-1">
                    Repeticiones
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setQuickReps((r) => Math.max(1, r - 1))}
                      className="w-8 h-9 shrink-0 bg-neutral-950 hover:bg-neutral-800 text-white font-bold rounded-lg border border-neutral-800"
                    >
                      -
                    </button>
                    <NumericInput
                      min={1}
                      max={200}
                      fallback={1}
                      value={quickReps}
                      onChange={setQuickReps}
                      className="flex-1 min-w-0 w-full h-9 bg-neutral-950 border border-neutral-800 focus:border-amber-400 rounded-xl text-center font-mono font-bold text-sm text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setQuickReps((r) => r + 1)}
                      className="w-8 h-9 shrink-0 bg-neutral-950 hover:bg-neutral-800 text-white font-bold rounded-lg border border-neutral-800"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-1 flex items-center gap-2">
                <button
                  type="submit"
                  className="flex-1 min-w-0 py-3 px-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-black text-[11px] sm:text-xs uppercase tracking-wide rounded-2xl shadow-lg shadow-amber-400/20 active:scale-[0.98] transition flex items-center justify-center gap-2"
                >
                  <Flame className="w-4 h-4 fill-current" />
                  <span className="truncate">
                    Sumar serie (+{fmtKg(quickWeight * quickReps)} kg)
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleFinishDuel}
                  className="shrink-0 px-3 sm:px-4 py-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-bold rounded-2xl transition flex items-center gap-1.5"
                >
                  <Trophy className="w-4 h-4 text-amber-400" />
                  <span>Finalizar</span>
                </button>
              </div>
            </form>
          </div>

          {/* Activity Feed (Live Logs) */}
          <div className="p-4 sm:p-5 bg-neutral-900/90 border border-neutral-800 rounded-3xl space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-2">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              Feed de Actividad en Vivo
            </h3>

            <div
              ref={logsContainerRef}
              className="max-h-48 overflow-y-auto space-y-2 pr-1 divide-y divide-neutral-800/60"
            >
              {room.logs.length === 0 ? (
                <div className="text-center py-6 text-xs text-neutral-500">
                  Aún no hay levantamientos registrados. ¡Mete tu primera serie!
                </div>
              ) : (
                room.logs.map((log) => (
                  <div key={log.id} className="pt-2 flex items-start justify-between text-xs">
                    <div className="flex items-start gap-2 min-w-0">
                      {log.emoji ? (
                        <span className="text-base">{log.emoji}</span>
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      )}
                      <span className="min-w-0 break-words">
                        <span className="font-bold text-white">{log.userName}</span>{' '}
                        <span className="text-neutral-300">{log.message}</span>
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-neutral-500 shrink-0 ml-2">
                      {new Date(log.timestamp).toLocaleTimeString('es-ES', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
