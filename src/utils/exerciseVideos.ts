import { supabase } from './supabaseClient';
import { DEFAULT_EXERCISES } from '../data/defaultExercises';

/**
 * Vídeos de técnica:
 *  1. El que hayas puesto tú en este móvil.
 *  2. El que haya puesto alguien del grupo (compartido en Supabase).
 *  3. Los que venían de serie.
 */
const LOCAL_KEY = 'irontrack_exercise_videos';
const SHARED_KEY = 'irontrack_shared_videos';
const ACCOUNT_KEY = 'irontrack_account';

const BUILT_IN: Record<string, string> = {
  ex_bench_press_barbell: '4Y2ZdHCOXok',
  ex_barbell_back_squat: 'bEv6CCg2BC8',
  ex_deadlift_conventional: 'op9kVnSso6Q',
  ex_overhead_press_barbell: '2yjwXTZQDDI',
  ex_barbell_bent_over_row: 'T3N-TO4reRQ',
  ex_pullups: 'eGo4IYlbE5g',
  ex_lat_pulldown_wide: 'CAwf7n6Luuc',
  ex_romanian_deadlift_barbell: 'JCXUYuzwNrM',
  ex_leg_press_45: 'IZxyjW7MPJQ',
};

const DEFAULT_IDS = new Set(DEFAULT_EXERCISES.map((e) => e.id));

const read = (key: string): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}');
  } catch {
    return {};
  }
};
const write = (key: string, v: Record<string, string>) => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* nada */
  }
};

/** Saca el ID de 11 caracteres de una URL de YouTube (o lo devuelve si ya es un ID) */
export function youtubeId(input?: string | null): string {
  if (!input) return '';
  const t = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(t)) return t;
  const m = t.match(/(?:youtu\.be\/|v\/|embed\/|shorts\/|live\/|watch\?v=|&v=)([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : '';
}

export function youtubeSearchUrl(name: string): string {
  const clean = name.replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`técnica ${clean}`)}`;
}

export type VideoSource = 'mine' | 'group' | 'default' | null;

export const exerciseVideos = {
  get(exerciseId: string): { id: string; source: VideoSource } {
    const mine = read(LOCAL_KEY)[exerciseId];
    if (mine) return { id: mine, source: 'mine' };
    const group = read(SHARED_KEY)[exerciseId];
    if (group) return { id: group, source: 'group' };
    const def = BUILT_IN[exerciseId];
    if (def) return { id: def, source: 'default' };
    return { id: '', source: null };
  },

  /** Guarda el vídeo en este móvil y, si es un ejercicio de la lista y tienes cuenta, lo comparte con el grupo */
  async set(exerciseId: string, input: string): Promise<{ shared: boolean }> {
    const id = youtubeId(input);
    const local = read(LOCAL_KEY);
    if (id) local[exerciseId] = id;
    else delete local[exerciseId];
    write(LOCAL_KEY, local);

    let token: string | null = null;
    try {
      token = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || 'null')?.token ?? null;
    } catch {
      token = null;
    }
    if (!token || !DEFAULT_IDS.has(exerciseId)) return { shared: false };
    const { error } = await supabase.rpc('video_set', { p_token: token, p_exercise_id: exerciseId, p_video_id: id });
    if (error) return { shared: false };
    const shared = read(SHARED_KEY);
    if (id) shared[exerciseId] = id;
    else delete shared[exerciseId];
    write(SHARED_KEY, shared);
    return { shared: true };
  },

  /** Descarga los vídeos que ha puesto el grupo (al abrir la app) */
  async refreshShared(): Promise<void> {
    try {
      const { data, error } = await supabase.rpc('videos_list');
      if (!error && data && typeof data === 'object') write(SHARED_KEY, data as Record<string, string>);
    } catch {
      /* sin conexión: se usa lo último guardado */
    }
  },

  /** Antes los vídeos se guardaban copiando el ejercicio entero (y salía repetido). Se pasan a su sitio. */
  migrateFromCustomExercises(custom: { id: string; videoYoutubeId?: string; videoUrl?: string }[]) {
    const local = read(LOCAL_KEY);
    let changed = false;
    custom.forEach((c) => {
      if (!DEFAULT_IDS.has(c.id)) return;
      const id = youtubeId(c.videoYoutubeId) || youtubeId(c.videoUrl);
      if (id && !local[c.id]) {
        local[c.id] = id;
        changed = true;
      }
    });
    if (changed) write(LOCAL_KEY, local);
  },
};
