import { SetType } from '../types/gym';

/** Tipos de serie: cómo se ven en el editor de rutina y en el entreno */
export const SET_TYPE_INFO: Record<SetType, { label: string; short: string; cls: string }> = {
  normal: { label: 'Normal', short: '', cls: 'bg-neutral-800 text-white' },
  calentamiento: { label: 'Calentamiento', short: 'C', cls: 'bg-amber-950 text-amber-300' },
  dropset: { label: 'Drop set', short: 'D', cls: 'bg-[#10203A] text-[#7FB0FF]' },
  fallo: { label: 'Al fallo', short: 'F', cls: 'bg-[#3A1414] text-[#F27A73]' },
};

export const SET_TYPE_ORDER: SetType[] = ['normal', 'calentamiento', 'dropset', 'fallo'];

/** La lista de tipos con el largo justo (rellena con "normal") */
export function fitTypes(types: SetType[] | undefined, n: number): SetType[] {
  return Array.from({ length: Math.max(0, n) }, (_, i) => types?.[i] || 'normal');
}

/** Para guardar en la rutina: nada si todas son normales */
export function storedTypes(types: SetType[] | undefined, n: number): SetType[] | undefined {
  const t = fitTypes(types, n);
  return t.some((x) => x !== 'normal') ? t : undefined;
}

/** "2 calent. + 3 + 1 drop" (o "3" si todas normales) */
export function typesSummary(types: SetType[] | undefined, n: number): string {
  const t = fitTypes(types, n);
  const c = (k: SetType) => t.filter((x) => x === k).length;
  const parts: string[] = [];
  if (c('calentamiento')) parts.push(`${c('calentamiento')} calent.`);
  if (c('normal')) parts.push(String(c('normal')));
  if (c('fallo')) parts.push(`${c('fallo')} al fallo`);
  if (c('dropset')) parts.push(`${c('dropset')} drop`);
  return parts.join(' + ') || String(n);
}
