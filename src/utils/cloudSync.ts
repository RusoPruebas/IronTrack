import { CompletedWorkout, Exercise, RoutineTemplate, UserProfile, CableMachine } from '../types/gym';
import type { Tombstones } from './storage';

/**
 * Une los datos de este móvil con los de la nube sin perder nada:
 *  - Entrenos: se juntan todos (por id). Solo desaparece uno si se borró en algún móvil.
 *  - Rutinas: si una se editó en los dos, gana la última edición. El orden, el del último que reordenó.
 *  - Ejercicios propios y poleas: se juntan.
 *  - Perfil (peso, sexo): gana el último cambio.
 * Devuelve el JSON de copia ya unido (mismo formato que storage.exportAllData).
 */

interface Backup {
  version?: number;
  exportDate?: string;
  customExercises?: string | null;
  routines?: string | null;
  workoutHistory?: string | null;
  personalRecords?: string | null;
  settings?: string | null;
  userProfile?: string | null;
  cables?: string | null;
  cablePersonalRecords?: string | null;
  deleted?: string | null;
  routinesOrderAt?: string | null;
  weekPlan?: string | null;
  gyms?: string | null;
  bodyLog?: string | null;
}

const parse = <T,>(s: string | null | undefined, fallback: T): T => {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
};

const emptyTomb = (): Tombstones => ({ routines: {}, workouts: {}, exercises: {}, body: {}, gyms: {} });

function mergeTombstones(a: Tombstones, b: Tombstones): Tombstones {
  const out = emptyTomb();
  (['routines', 'workouts', 'exercises', 'body', 'gyms'] as const).forEach((k) => {
    const o: Record<string, number> = { ...(a[k] || {}) };
    Object.entries(b[k] || {}).forEach(([id, t]) => (o[id] = Math.max(o[id] || 0, t)));
    out[k] = o;
  });
  return out;
}

const wTime = (w: CompletedWorkout) => w.endTime || w.startTime || 0;

export function mergeBackups(localStr: string, cloudStr: string): string {
  const L = parse<Backup>(localStr, {});
  const C = parse<Backup>(cloudStr, {});
  const tomb = mergeTombstones(parse(L.deleted, emptyTomb()), parse(C.deleted, emptyTomb()));

  // Entrenos
  const byId = new Map<string, CompletedWorkout>();
  [...parse<CompletedWorkout[]>(C.workoutHistory, []), ...parse<CompletedWorkout[]>(L.workoutHistory, [])].forEach((w) => {
    if (!w?.id || tomb.workouts[w.id]) return;
    byId.set(w.id, w); // si está en los dos, se queda la de este móvil
  });
  const history = [...byId.values()].sort((a, b) => wTime(b) - wTime(a));

  // Rutinas
  const lr = parse<RoutineTemplate[] | null>(L.routines, null);
  const cr = parse<RoutineTemplate[] | null>(C.routines, null);
  let routines: RoutineTemplate[] | null = null;
  if (lr || cr) {
    const pick = new Map<string, RoutineTemplate>();
    const consider = (r: RoutineTemplate) => {
      if (!r?.id) return;
      const dead = tomb.routines[r.id];
      if (dead && dead >= (r.updatedAt || 0)) return;
      const cur = pick.get(r.id);
      if (!cur || (r.updatedAt || 0) > (cur.updatedAt || 0)) pick.set(r.id, r);
    };
    (lr || []).forEach(consider); // empate: gana este móvil
    (cr || []).forEach(consider);
    const lOrder = Number(L.routinesOrderAt || 0);
    const cOrder = Number(C.routinesOrderAt || 0);
    const first = cOrder > lOrder ? cr || [] : lr || [];
    const second = cOrder > lOrder ? lr || [] : cr || [];
    const seen = new Set<string>();
    routines = [];
    [...first, ...second].forEach((r) => {
      if (!r?.id || seen.has(r.id) || !pick.has(r.id)) return;
      seen.add(r.id);
      routines!.push(pick.get(r.id)!);
    });
  }

  // Ejercicios propios y poleas (unión; en conflicto, este móvil)
  const unionById = <T extends { id: string }>(a: T[], b: T[], dead: Record<string, number> = {}) => {
    const m = new Map<string, T>();
    [...b, ...a].forEach((x) => x?.id && !dead[x.id] && m.set(x.id, x));
    return [...m.values()];
  };
  const custom = unionById(parse<Exercise[]>(L.customExercises, []), parse<Exercise[]>(C.customExercises, []), tomb.exercises);
  const cables = unionById(parse<CableMachine[]>(L.cables, []), parse<CableMachine[]>(C.cables, []));
  const gyms = unionById(parse<{ id: string }[]>(L.gyms, []), parse<{ id: string }[]>(C.gyms, []), tomb.gyms || {});
  const bodyLog = unionById(parse<{ id: string }[]>(L.bodyLog, []), parse<{ id: string }[]>(C.bodyLog, []), tomb.body || {});

  // Perfil: el último cambio
  const lp = parse<UserProfile | null>(L.userProfile, null);
  const cp = parse<UserProfile | null>(C.userProfile, null);
  const profile = lp && cp ? ((cp.updatedAt || 0) > (lp.updatedAt || 0) ? cp : lp) : lp || cp;

  // Plan semanal: el último cambio
  const lw = parse<{ updatedAt?: number } | null>(L.weekPlan, null);
  const cw = parse<{ updatedAt?: number } | null>(C.weekPlan, null);
  const weekPlan = lw && cw ? ((cw.updatedAt || 0) > (lw.updatedAt || 0) ? C.weekPlan : L.weekPlan) : L.weekPlan || C.weekPlan || null;

  const merged: Backup = {
    version: 1,
    exportDate: new Date().toISOString(),
    customExercises: custom.length || L.customExercises || C.customExercises ? JSON.stringify(custom) : null,
    routines: routines ? JSON.stringify(routines) : null,
    workoutHistory: JSON.stringify(history),
    // Los récords se recalculan con el historial unido al cargarlo
    personalRecords: L.personalRecords ?? C.personalRecords ?? null,
    settings: L.settings ?? C.settings ?? null,
    userProfile: profile ? JSON.stringify(profile) : null,
    cables: cables.length || L.cables || C.cables ? JSON.stringify(cables) : null,
    cablePersonalRecords: L.cablePersonalRecords ?? C.cablePersonalRecords ?? null,
    deleted: JSON.stringify(tomb),
    weekPlan,
    gyms: gyms.length || L.gyms || C.gyms ? JSON.stringify(gyms) : null,
    bodyLog: bodyLog.length || L.bodyLog || C.bodyLog ? JSON.stringify(bodyLog) : null,
    routinesOrderAt: String(Math.max(Number(L.routinesOrderAt || 0), Number(C.routinesOrderAt || 0)) || '') || null,
  };
  return JSON.stringify(merged, null, 2);
}

/** Huella del contenido (sin la fecha de exportación) para saber si algo ha cambiado */
export function contentKey(backupStr: string): string {
  const b = parse<Backup>(backupStr, {});
  const pick = [b.customExercises, b.routines, b.workoutHistory, b.userProfile, b.cables, b.deleted, b.routinesOrderAt, b.weekPlan, b.gyms, b.bodyLog];
  const s = JSON.stringify(pick);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${s.length}:${h >>> 0}`;
}
