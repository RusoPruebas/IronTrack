import type { RealtimeChannel } from '@supabase/supabase-js';
import { ActivityLog, CompetitionRoom, Participant } from '../types/competition';
import { storage } from './storage';
import { supabase } from './supabaseClient';

type ReactionData = { userId: string; userName: string; emoji: string };

const ROOM_STORAGE_KEY = 'irontrack_duel_room_code';
const REQUEST_TIMEOUT_MS = 10000;

// Corta cualquier petición que tarde demasiado para que la UI nunca se quede colgada
function withTimeout<T>(promise: PromiseLike<T>, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), REQUEST_TIMEOUT_MS);
    Promise.resolve(promise).then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function isNativeApp(): boolean {
  return (
    typeof (window as any).Capacitor !== 'undefined' &&
    !!(window as any).Capacitor?.isNativePlatform?.()
  );
}

export class CompetitionService {
  private channel: RealtimeChannel | null = null;
  private subscribed = false;
  private currentRoomCode: string | null = null;
  private currentRoom: CompetitionRoom | null = null;
  private onlineUserIds: Set<string> = new Set();
  private lastError: string | null = null;
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;

  private updateCallbacks: Set<(room: CompetitionRoom) => void> = new Set();
  private reactionCallbacks: Set<(data: ReactionData) => void> = new Set();
  private connectionCallbacks: Set<(connected: boolean) => void> = new Set();

  constructor() {
    if (typeof window === 'undefined') return;

    // Al volver a la app (móvil en segundo plano) recargamos el estado de la sala
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.currentRoomCode) {
        this.scheduleRefresh(0);
      }
    });

    // Si la app se cerró en mitad de un duelo, volvemos a entrar automáticamente
    const savedCode = localStorage.getItem(ROOM_STORAGE_KEY);
    if (savedCode) {
      setTimeout(() => {
        if (!this.currentRoomCode) this.connect(savedCode);
      }, 0);
    }
  }

  // ---------- Identidad del usuario ----------
  getUserId(): string {
    let id = localStorage.getItem('irontrack_duel_user_id');
    if (!id) {
      id = `user_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 7)}`;
      localStorage.setItem('irontrack_duel_user_id', id);
    }
    return id;
  }

  getUserName(): string {
    const profile = storage.getUserProfile();
    return profile?.name || localStorage.getItem('irontrack_duel_user_name') || 'Atleta 1';
  }

  setUserName(name: string): void {
    localStorage.setItem('irontrack_duel_user_name', name.trim());
    const profile = storage.getUserProfile();
    storage.saveUserProfile({ ...profile, name: name.trim() });
  }

  getUserAvatar(): string {
    return localStorage.getItem('irontrack_duel_user_avatar') || '🦍';
  }

  setUserAvatar(avatar: string): void {
    localStorage.setItem('irontrack_duel_user_avatar', avatar);
  }

  // ---------- Estado ----------
  getCurrentRoom(): CompetitionRoom | null {
    return this.currentRoom;
  }

  getCurrentRoomCode(): string | null {
    return this.currentRoomCode;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  isConnected(): boolean {
    return this.subscribed;
  }

  onRoomUpdate(callback: (room: CompetitionRoom) => void): () => void {
    this.updateCallbacks.add(callback);
    if (this.currentRoom) callback(this.currentRoom);
    return () => this.updateCallbacks.delete(callback);
  }

  onReaction(callback: (data: ReactionData) => void): () => void {
    this.reactionCallbacks.add(callback);
    return () => this.reactionCallbacks.delete(callback);
  }

  onConnectionChange(callback: (connected: boolean) => void): () => void {
    this.connectionCallbacks.add(callback);
    callback(this.isConnected());
    return () => this.connectionCallbacks.delete(callback);
  }

  private notifyConnection(connected: boolean) {
    this.subscribed = connected;
    this.connectionCallbacks.forEach((cb) => cb(connected));
  }

  private notifyUpdate(room: CompetitionRoom) {
    this.updateCallbacks.forEach((cb) => cb(room));
  }

  // Texto/enlace para invitar. En la app instalada no hay URL pública, así que se comparte el código.
  getShareText(code: string): string {
    const publicUrl = import.meta.env.VITE_PUBLIC_APP_URL as string | undefined;
    if (publicUrl) return `${publicUrl.replace(/\/$/, '')}/?duel=${code}`;
    if (isNativeApp() || window.location.hostname === 'localhost') {
      return `¡Te reto a un duelo en IronTrack! Entra en Duelo y usa el código ${code}`;
    }
    return `${window.location.origin}${window.location.pathname}?duel=${code}`;
  }

  // ---------- Conexión a una sala ----------
  async connect(roomCode: string): Promise<boolean> {
    const code = roomCode.toUpperCase().trim();
    if (!code) return false;
    this.lastError = null;

    if (this.currentRoomCode && this.currentRoomCode !== code) {
      await this.teardownChannel();
      this.currentRoom = null;
    }
    this.currentRoomCode = code;

    try {
      const { data: joined, error } = await withTimeout(
        supabase.rpc('duel_join_room', {
          p_code: code,
          p_user_id: this.getUserId(),
          p_name: this.getUserName(),
          p_avatar: this.getUserAvatar(),
        }),
        'El servidor tarda demasiado en responder. Revisa tu conexión.'
      );
      if (error) throw error;
      if (!joined) {
        this.lastError = `La sala ${code} no existe o ha caducado.`;
        this.forgetRoom();
        return false;
      }

      localStorage.setItem(ROOM_STORAGE_KEY, code);
      await this.refreshRoom();
      this.subscribeToRoom(code);
      return true;
    } catch (e: any) {
      console.warn('Error al conectar al duelo:', e);
      this.lastError = e?.message?.includes('tarda demasiado')
        ? e.message
        : 'No se pudo conectar al duelo. Revisa tu conexión a internet.';
      this.currentRoomCode = null;
      this.notifyConnection(false);
      return false;
    }
  }

  private subscribeToRoom(code: string) {
    if (this.channel) return;

    const userId = this.getUserId();
    const channel = supabase.channel(`duel:${code}`, {
      config: { presence: { key: userId } },
    });

    channel
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'duel_participants', filter: `room_code=eq.${code}` },
        () => this.scheduleRefresh()
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'duel_logs', filter: `room_code=eq.${code}` },
        (payload) => {
          const row = payload.new as any;
          if (row?.type === 'reaction') {
            const data: ReactionData = { userId: row.user_id, userName: row.user_name, emoji: row.emoji || '🔥' };
            this.reactionCallbacks.forEach((cb) => cb(data));
          }
          this.scheduleRefresh();
        }
      )
      .on('presence', { event: 'sync' }, () => {
        this.onlineUserIds = new Set(Object.keys(channel.presenceState()));
        this.applyPresence();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          this.notifyConnection(true);
          channel.track({ online_at: Date.now() });
          // Recuperar lo que haya pasado mientras estábamos desconectados
          this.scheduleRefresh(0);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          // supabase-js reintenta solo; aquí solo reflejamos el estado
          this.notifyConnection(false);
        }
      });

    this.channel = channel;
  }

  private async teardownChannel() {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    this.refreshTimer = null;
    if (this.channel) {
      const ch = this.channel;
      this.channel = null;
      try {
        await supabase.removeChannel(ch);
      } catch {
        /* ignorar */
      }
    }
    this.onlineUserIds = new Set();
    this.notifyConnection(false);
  }

  private forgetRoom() {
    localStorage.removeItem(ROOM_STORAGE_KEY);
    this.currentRoomCode = null;
    this.currentRoom = null;
  }

  // ---------- Lectura del estado de la sala ----------
  private scheduleRefresh(delay = 120) {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = null;
      this.refreshRoom().catch((e) => console.warn('Error refrescando la sala:', e));
    }, delay);
  }

  private async refreshRoom(): Promise<void> {
    const code = this.currentRoomCode;
    if (!code) return;

    const [roomRes, participantsRes, logsRes] = await withTimeout(
      Promise.all([
        supabase.from('duel_rooms').select('*').eq('code', code).maybeSingle(),
        supabase.from('duel_participants').select('*').eq('room_code', code).order('joined_at'),
        supabase
          .from('duel_logs')
          .select('*')
          .eq('room_code', code)
          .order('created_at', { ascending: false })
          .limit(50),
      ]),
      'El servidor tarda demasiado en responder.'
    );

    if (code !== this.currentRoomCode) return; // cambiamos de sala mientras tanto
    if (roomRes.error) throw roomRes.error;
    if (participantsRes.error) throw participantsRes.error;
    if (logsRes.error) throw logsRes.error;
    if (!roomRes.data) {
      this.lastError = 'La sala ha caducado.';
      return;
    }

    const participants: Record<string, Participant> = {};
    for (const p of participantsRes.data || []) {
      participants[p.user_id] = {
        id: p.user_id,
        name: p.name,
        avatar: p.avatar,
        totalVolumeKg: p.total_volume_kg,
        totalReps: p.total_reps,
        totalSets: p.total_sets,
        isResting: p.is_resting,
        restTimer: p.rest_timer,
        isFinished: p.is_finished,
        connected: false,
        lastActivity: Date.parse(p.last_activity),
        recentSets: Array.isArray(p.recent_sets) ? p.recent_sets : [],
      };
    }

    const logs: ActivityLog[] = (logsRes.data || []).map((l: any) => ({
      id: String(l.id),
      userId: l.user_id,
      userName: l.user_name,
      type: l.type,
      message: l.message,
      emoji: l.emoji ?? undefined,
      timestamp: Date.parse(l.created_at),
    }));

    this.currentRoom = {
      code: roomRes.data.code,
      createdAt: Date.parse(roomRes.data.created_at),
      mode: roomRes.data.mode,
      targetExercise: roomRes.data.target_exercise || '',
      participants,
      logs,
    };
    this.applyPresence();
  }

  // Marca quién está conectado ahora mismo según la presencia del canal
  private applyPresence() {
    if (!this.currentRoom) return;
    const myId = this.getUserId();
    const participants: Record<string, Participant> = {};
    for (const [id, p] of Object.entries(this.currentRoom.participants)) {
      participants[id] = {
        ...p,
        connected: id === myId ? this.subscribed : this.onlineUserIds.has(id),
      };
    }
    this.currentRoom = { ...this.currentRoom, participants };
    this.notifyUpdate(this.currentRoom);
  }

  // ---------- Acciones ----------
  private async call(fn: string, args: Record<string, unknown>) {
    if (!this.currentRoomCode) return;
    try {
      const { error } = await withTimeout(supabase.rpc(fn, args), 'Tiempo de espera agotado');
      if (error) throw error;
      this.scheduleRefresh(0);
    } catch (e) {
      console.warn(`Error en ${fn}:`, e);
    }
  }

  async createRoom(mode: 'tonnage' | 'reps' | 'freestyle' = 'tonnage', targetExercise?: string): Promise<string> {
    this.lastError = null;
    let code: string;
    try {
      const { data, error } = await withTimeout(
        supabase.rpc('duel_create_room', { p_mode: mode, p_target_exercise: targetExercise || '' }),
        'El servidor tarda demasiado en responder. Revisa tu conexión.'
      );
      if (error) throw error;
      code = data as string;
    } catch (e: any) {
      console.warn('Error creando la sala:', e);
      const message: string = e?.message?.includes('tarda demasiado')
        ? e.message
        : 'No se pudo crear la sala. Revisa tu conexión a internet.';
      this.lastError = message;
      throw new Error(message);
    }

    const ok = await this.connect(code);
    if (!ok) throw new Error(this.lastError || 'No se pudo entrar en la sala.');
    return code;
  }

  async joinRoom(roomCode: string, name?: string, avatar?: string): Promise<boolean> {
    if (name) this.setUserName(name);
    if (avatar) this.setUserAvatar(avatar);
    return this.connect(roomCode);
  }

  logSet(exerciseName: string, weight: number, reps: number): void {
    this.call('duel_log_set', {
      p_code: this.currentRoomCode,
      p_user_id: this.getUserId(),
      p_exercise_name: exerciseName,
      p_weight: weight,
      p_reps: reps,
    });
  }

  setResting(isResting: boolean, restTimer: number = 90): void {
    this.call('duel_set_resting', {
      p_code: this.currentRoomCode,
      p_user_id: this.getUserId(),
      p_is_resting: isResting,
      p_rest_timer: restTimer,
    });
  }

  sendReaction(emoji: string): void {
    this.call('duel_send_reaction', {
      p_code: this.currentRoomCode,
      p_user_id: this.getUserId(),
      p_emoji: emoji,
    });
  }

  finishWorkout(): void {
    this.call('duel_finish', { p_code: this.currentRoomCode, p_user_id: this.getUserId() });
  }

  resetDuel(): void {
    this.call('duel_reset', { p_code: this.currentRoomCode, p_user_id: this.getUserId() });
  }

  leaveRoom(): void {
    this.teardownChannel();
    this.forgetRoom();
    this.lastError = null;
  }
}

export const competitionService = new CompetitionService();
