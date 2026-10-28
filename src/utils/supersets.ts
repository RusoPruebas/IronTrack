/** Superseries: ejercicios seguidos con el mismo supersetId se hacen uno detrás de otro sin descanso */
type Item = { supersetId?: string };

const newId = () => `ss_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const isLinkedWithNext = (list: Item[], i: number) =>
  !!list[i]?.supersetId && list[i]?.supersetId === list[i + 1]?.supersetId;

/** Une o separa el ejercicio i con el siguiente */
export function toggleLinkWithNext<T extends Item>(list: T[], i: number): T[] {
  if (i < 0 || i >= list.length - 1) return list;
  const next = list.map((x) => ({ ...x }));
  if (isLinkedWithNext(next, i)) {
    // Separar: desde i+1 hasta el final del grupo pasa a ser otro grupo
    const old = next[i].supersetId;
    const fresh = newId();
    for (let k = i + 1; k < next.length && next[k].supersetId === old; k++) next[k].supersetId = fresh;
  } else {
    const id = next[i].supersetId || next[i + 1].supersetId || newId();
    const otherId = next[i + 1].supersetId;
    next[i].supersetId = id;
    for (let k = i + 1; k < next.length && (k === i + 1 || (otherId && next[k].supersetId === otherId)); k++) {
      next[k].supersetId = id;
    }
  }
  return cleanSupersets(next);
}

/** Quita los grupos de un solo ejercicio (o que ya no son consecutivos) */
export function cleanSupersets<T extends Item>(list: T[]): T[] {
  return list.map((x, i) => {
    if (!x.supersetId) return x;
    const linked = list[i - 1]?.supersetId === x.supersetId || list[i + 1]?.supersetId === x.supersetId;
    return linked ? x : { ...x, supersetId: undefined };
  });
}

/** Letra de cada superserie (A, B, C…) según el orden en la lista */
export function supersetLabels(list: Item[]): Record<string, string> {
  const labels: Record<string, string> = {};
  let n = 0;
  cleanSupersets(list).forEach((x) => {
    if (x.supersetId && !labels[x.supersetId]) labels[x.supersetId] = String.fromCharCode(65 + (n++ % 26));
  });
  return labels;
}
