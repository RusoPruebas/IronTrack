import { Exercise, RoutineTemplate } from '../types/gym';
import { storage } from './storage';
import { supabase } from './supabaseClient';

/**
 * Compartir una rutina con un código (K7Q2MX), un enlace o un QR.
 * No hace falta cuenta ni ser amigos: la rutina se guarda en el servidor con su código.
 */

export const SHARE_BASE = 'https://iron-track-puce.vercel.app';
export const shareLink = (code: string) => `${SHARE_BASE}/?r=${code}`;

export interface SharedPayload {
  v: 1;
  title: string;
  description?: string;
  color?: string;
  exercises: RoutineTemplate['exercises'];
  /** Ejercicios personalizados que lleva (para crearlos en el otro móvil) */
  custom?: Exercise[];
}

export interface OpenedShare {
  routine: SharedPayload;
  author?: string;
  code: string;
}

const withTimeout = <T,>(p: PromiseLike<T>, ms = 12000) =>
  Promise.race([Promise.resolve(p), new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

export function buildPayload(r: RoutineTemplate, includeWeights: boolean): SharedPayload {
  const all = storage.getExercises();
  const customIds = new Set(storage.getExercises().filter((e) => e.isCustom).map((e) => e.id));
  const custom = r.exercises
    .filter((e) => customIds.has(e.exerciseId))
    .map((e) => all.find((x) => x.id === e.exerciseId)!)
    .filter(Boolean)
    .map(({ id, name, category, equipment, secondaryMuscles }) => ({ id, name, category, equipment, secondaryMuscles }));
  return {
    v: 1,
    title: r.title,
    description: r.description,
    color: r.color,
    exercises: r.exercises.map((e) => ({
      ...e,
      cableId: undefined, // las poleas son de tu gimnasio
      defaultWeight: includeWeights ? e.defaultWeight ?? lastTopWeight(e.exerciseId) : 0,
    })),
    custom: custom.length ? custom : undefined,
  };
}

function lastTopWeight(exerciseId: string): number {
  const prev = storage.getPreviousSetsForExercise(exerciseId);
  const work = prev.filter((p) => p.type !== 'calentamiento' && p.type !== 'dropset');
  return work.length ? Math.max(...work.map((p) => p.weight)) : 0;
}

export async function createShare(r: RoutineTemplate, includeWeights: boolean, author?: string): Promise<string> {
  const { data, error } = await withTimeout(supabase.rpc('share_routine', { p_routine: buildPayload(r, includeWeights), p_author: author || null }));
  if (error || typeof data !== 'string') throw new Error(error?.message || 'No se pudo compartir');
  return data;
}

/** Saca el código de un texto: "K7Q2MX", un enlace …?r=K7Q2MX o …/r/K7Q2MX */
export function parseShareCode(text: string): string | null {
  const t = text.trim();
  const m = t.match(/[?&]r=([A-Za-z0-9]{6})\b/) || t.match(/\/r\/([A-Za-z0-9]{6})\b/) || t.match(/^([A-Za-z0-9]{6})$/);
  return m ? m[1].toUpperCase() : null;
}

export async function openShare(code: string): Promise<OpenedShare | null> {
  const { data, error } = await withTimeout(supabase.rpc('get_shared_routine', { p_code: code.toUpperCase() }));
  if (error) throw new Error(error.message);
  if (!data) return null;
  const d = data as { routine: SharedPayload; author?: string };
  if (!d.routine || !Array.isArray(d.routine.exercises)) return null;
  return { routine: d.routine, author: d.author || undefined, code: code.toUpperCase() };
}

/** Guarda la rutina recibida en tus rutinas (crea los ejercicios personalizados que falten) */
export function importShare(s: OpenedShare): RoutineTemplate {
  const known = new Set(storage.getExercises().map((e) => e.id));
  (s.routine.custom || []).forEach((ex) => {
    if (!known.has(ex.id)) storage.saveCustomExercise({ ...ex, isCustom: true } as Exercise);
  });
  const ok = new Set(storage.getExercises().map((e) => e.id));
  const ssMap: Record<string, string> = {};
  const routine: RoutineTemplate = {
    id: `routine_${Date.now()}`,
    title: s.routine.title.slice(0, 60),
    description: s.routine.description,
    color: s.routine.color || '#f59e0b',
    folder: s.author ? `De ${s.author}` : 'Compartidas',
    exercises: s.routine.exercises
      .filter((e) => ok.has(e.exerciseId))
      .map((e) => ({
        ...e,
        cableId: undefined,
        supersetId: e.supersetId ? (ssMap[e.supersetId] ||= `ss_${Math.random().toString(36).slice(2, 9)}`) : undefined,
      })),
  };
  storage.saveRoutine(routine);
  return routine;
}

/** Código pendiente en la dirección (?r=CODE) al abrir la app desde un enlace */
export function takeCodeFromUrl(): string | null {
  try {
    const code = parseShareCode(window.location.href);
    if (!code) return null;
    const u = new URL(window.location.href);
    u.searchParams.delete('r');
    window.history.replaceState(null, '', u.pathname + (u.search === '?' ? '' : u.search) + u.hash);
    return code;
  } catch {
    return null;
  }
}
