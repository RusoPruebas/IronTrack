/**
 * La mancuerna de la racha: 6 fases según las semanas seguidas entrenando
 * y 3 estados de ánimo. Devuelve un SVG (texto) de 160×160 para usarlo en la app y en el widget.
 */

export type MascotMood = 'happy' | 'worried' | 'sleeping';

export const MASCOT_STAGES = [
  { weeks: 0, name: 'Mancuernita' },
  { weeks: 1, name: 'Calentando' },
  { weeks: 4, name: 'En forma' },
  { weeks: 12, name: 'Machaca' },
  { weeks: 26, name: 'Fuerte' },
  { weeks: 52, name: 'Leyenda' },
] as const;

export const stageForWeeks = (weeks: number) => {
  let s = 0;
  MASCOT_STAGES.forEach((st, i) => {
    if (weeks >= st.weeks) s = i;
  });
  return s;
};

const ORANGE = '#F5A524';
const ORANGE_DK = '#8A5A14';
const STEEL = '#8B8B93';
const STEEL_DK = '#5A5A62';
const BAR = '#A1A1AA';
const SKIN = '#D4D4D8';
const INK = '#0B0B0C';
const RED = '#F25C54';
const GOLD = '#FFD58F';

interface Plate {
  w: number;
  h: number;
  c: string;
}

const PLATES: Plate[][] = [
  [{ w: 14, h: 46, c: STEEL }],
  [
    { w: 14, h: 54, c: STEEL },
    { w: 8, h: 38, c: STEEL_DK },
  ],
  [
    { w: 16, h: 62, c: ORANGE },
    { w: 10, h: 46, c: STEEL },
  ],
  [
    { w: 16, h: 72, c: ORANGE },
    { w: 11, h: 54, c: ORANGE_DK },
  ],
  [
    { w: 15, h: 80, c: ORANGE },
    { w: 12, h: 64, c: ORANGE_DK },
    { w: 10, h: 48, c: STEEL },
  ],
  [
    { w: 15, h: 90, c: ORANGE },
    { w: 12, h: 74, c: ORANGE_DK },
    { w: 10, h: 54, c: STEEL },
  ],
];

export function mascotSvg(stage: number, mood: MascotMood = 'happy', size = 160, label?: string): string {
  const st = Math.max(0, Math.min(5, stage));
  const plates = PLATES[st];
  const wp = plates.reduce((n, p) => n + p.w, 0);
  const x0 = Math.max(4, 44 - wp);
  const cy = 92;
  const rx = st >= 4 ? 28 : st >= 2 ? 26 : 24;
  const ry = rx - 2;
  const hasBelt = st === 4;
  const fy = hasBelt ? -8 : 0; // la cara sube un poco para dejar sitio al cinturón
  const legW = st >= 4 ? 7 : st >= 2 ? 6 : 5;
  const out: string[] = [];

  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="${size}" height="${size}"${
      label ? ` role="img" aria-label="${label}"` : ' aria-hidden="true"'
    }>`
  );
  // sombra
  out.push(`<ellipse cx="80" cy="150" rx="${46 + st * 4}" ry="6" fill="#000" fill-opacity="0.45"/>`);
  // barra y topes
  out.push(`<rect x="${x0 - 4}" y="${cy - 5}" width="${160 - 2 * (x0 - 4)}" height="10" rx="5" fill="${BAR}"/>`);
  out.push(`<rect x="${x0 - 8}" y="${cy - 7}" width="7" height="14" rx="3" fill="${STEEL_DK}"/>`);
  out.push(`<rect x="${161 - x0}" y="${cy - 7}" width="7" height="14" rx="3" fill="${STEEL_DK}"/>`);
  // discos (de fuera a dentro)
  let x = x0;
  plates.forEach((p) => {
    out.push(`<rect x="${x}" y="${cy - p.h / 2}" width="${p.w}" height="${p.h}" rx="5" fill="${p.c}"/>`);
    out.push(`<rect x="${160 - x - p.w}" y="${cy - p.h / 2}" width="${p.w}" height="${p.h}" rx="5" fill="${p.c}"/>`);
    x += p.w;
  });
  // piernas
  out.push(
    `<path d="M70 ${cy + ry - 4} L66 141 M90 ${cy + ry - 4} L94 141" stroke="${BAR}" stroke-width="${legW}" stroke-linecap="round"/>`
  );
  out.push(`<ellipse cx="66" cy="143" rx="${legW + 2}" ry="4" fill="${STEEL}"/><ellipse cx="94" cy="143" rx="${legW + 2}" ry="4" fill="${STEEL}"/>`);
  // brazos
  if (st === 1) {
    out.push(`<path d="M57 98 Q44 104 44 118 M103 98 Q116 104 116 118" fill="none" stroke="${SKIN}" stroke-width="5" stroke-linecap="round"/>`);
  } else if (st >= 2) {
    const big = st >= 5;
    const arm = big
      ? 'M56 80 Q42 72 44 54 Q48 46 54 50 Q52 62 60 70 Z'
      : 'M57 82 Q45 74 47 57 Q51 50 56 54 Q54 65 61 73 Z';
    const fist = big ? { x: 48, y: 50, r: 8 } : { x: 51, y: 54, r: 7 };
    out.push(`<path d="${arm}" fill="${SKIN}"/><circle cx="${fist.x}" cy="${fist.y}" r="${fist.r}" fill="${SKIN}"/>`);
    out.push(
      `<g transform="translate(160 0) scale(-1 1)"><path d="${arm}" fill="${SKIN}"/><circle cx="${fist.x}" cy="${fist.y}" r="${fist.r}" fill="${SKIN}"/></g>`
    );
    if (st >= 3) {
      // muñequeras
      out.push(`<rect x="${fist.x - 6}" y="${fist.y + 9}" width="11" height="6" rx="2" fill="${RED}" transform="rotate(-20 ${fist.x} ${fist.y + 12})"/>`);
      out.push(
        `<rect x="${160 - fist.x - 5}" y="${fist.y + 9}" width="11" height="6" rx="2" fill="${RED}" transform="rotate(20 ${160 - fist.x} ${fist.y + 12})"/>`
      );
    }
  }
  // cabeza
  out.push(`<ellipse cx="80" cy="${cy}" rx="${rx}" ry="${ry}" fill="${SKIN}"/>`);
  // cinta en la frente (fases 2-4)
  if (st >= 2 && st <= 3) {
    const top = cy - ry * 0.55 + fy * 0.5;
    out.push(
      `<path d="M${80 - rx + 1} ${top + 4} Q80 ${top - 9} ${80 + rx - 1} ${top + 4} L${80 + rx - 2} ${top + 11} Q80 ${top - 2} ${80 - rx + 2} ${top + 11} Z" fill="${RED}"/>`
    );
  }
  // cinturón
  if (hasBelt) {
    out.push(`<rect x="${80 - rx + 2}" y="${cy + 10}" width="${2 * rx - 4}" height="10" rx="3" fill="#5C3A0E"/>`);
    out.push(`<rect x="75" y="${cy + 8}" width="10" height="14" rx="2" fill="none" stroke="${st >= 5 ? GOLD : BAR}" stroke-width="2.5"/>`);
  }
  // cara
  const ey = cy + 3 + fy;
  const my = cy + 13 + fy;
  const glasses = st >= 5;
  if (mood === 'sleeping') {
    out.push(
      `<path d="M65 ${ey} Q70 ${ey + 4} 75 ${ey} M85 ${ey} Q90 ${ey + 4} 95 ${ey}" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`
    );
    out.push(`<ellipse cx="80" cy="${my}" rx="3.5" ry="2.5" fill="${INK}"/>`);
    out.push(
      `<text x="${108 + (st >= 4 ? 6 : 0)}" y="62" font-family="Inter, sans-serif" font-size="15" font-weight="700" fill="${STEEL}">z</text><text x="${
        119 + (st >= 4 ? 6 : 0)
      }" y="49" font-family="Inter, sans-serif" font-size="11" font-weight="700" fill="${STEEL_DK}">z</text>`
    );
  } else {
    if (glasses) {
      out.push(`<path d="M60 ${ey - 3} L100 ${ey - 3}" stroke="${INK}" stroke-width="3"/>`);
      out.push(`<rect x="59" y="${ey - 7}" width="18" height="11" rx="5" fill="${INK}"/><rect x="83" y="${ey - 7}" width="18" height="11" rx="5" fill="${INK}"/>`);
      out.push(`<path d="M62 ${ey - 4} L67 ${ey - 4} M86 ${ey - 4} L91 ${ey - 4}" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-opacity="0.7"/>`);
    } else {
      out.push(
        `<ellipse cx="70" cy="${ey}" rx="5.5" ry="6.5" fill="#fff"/><circle cx="71" cy="${ey + 1}" r="3.5" fill="${INK}"/><ellipse cx="90" cy="${ey}" rx="5.5" ry="6.5" fill="#fff"/><circle cx="91" cy="${ey + 1}" r="3.5" fill="${INK}"/>`
      );
    }
    if (mood === 'worried') {
      out.push(
        `<path d="M62 ${ey - 8} L74 ${ey - 12} M98 ${ey - 8} L86 ${ey - 12}" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`
      );
      out.push(
        `<path d="M72 ${my + 1} Q76 ${my - 2} 80 ${my + 1} Q84 ${my + 4} 88 ${my + 1}" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`
      );
      out.push(`<path d="M${80 + rx - 4} ${cy - 14} Q${80 + rx - 8} ${cy - 6} ${80 + rx - 4} ${cy - 4} Q${80 + rx} ${cy - 6} ${80 + rx - 4} ${cy - 14} Z" fill="#8FB4FF"/>`);
    } else {
      if (st >= 3 && !glasses) {
        out.push(`<path d="M61 ${ey - 8} L74 ${ey - 6} M99 ${ey - 8} L86 ${ey - 6}" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`);
      }
      out.push(`<path d="M72 ${my - 1} Q80 ${my + 6} 88 ${my - 1}" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`);
    }
  }
  // cadena de oro (leyenda)
  if (glasses) {
    out.push(`<path d="M60 ${cy + 12} Q80 ${cy + 32} 100 ${cy + 12}" fill="none" stroke="${GOLD}" stroke-width="3.5" stroke-dasharray="4 2.5" stroke-linecap="round"/>`);
    out.push(`<circle cx="80" cy="${cy + 25}" r="4.5" fill="${GOLD}"/>`);
  }
  out.push('</svg>');
  return out.join('');
}
