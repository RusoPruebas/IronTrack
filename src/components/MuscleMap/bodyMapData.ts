import { MuscleGroup } from '../../types/gym';

/**
 * Dibujo del cuerpo (diseño "1b": cuerpo relleno de fondo y músculos encima).
 * Se dibuja media figura (lado izquierdo, x < 100) y se refleja para el otro lado.
 * Se usa tanto en la app (componente BodyMap) como para generar la imagen del widget.
 */

type Shape =
  | { m: MuscleGroup | null; t: 'p'; d: string }
  | { m: MuscleGroup | null; t: 'r'; x: number; y: number; w: number; h: number; rx: number }
  | { m: MuscleGroup | null; t: 'e'; cx: number; cy: number; rx: number; ry: number };

const p = (m: MuscleGroup | null, d: string): Shape => ({ m, t: 'p', d });

/** Silueta (media figura) */
const SILHOUETTE =
  'M100 54 L91 54 Q90 61 87 63 Q72 70 58 74 Q43 79 40 96 Q37 112 38 128 Q36 146 36 160 Q32 178 30 198 Q27 216 27 228 Q26 242 34 245 Q43 245 43 232 Q45 214 51 192 Q57 172 61 150 L64 134 Q65 160 66 180 Q66 196 63 212 Q57 242 59 282 Q61 304 65 317 Q63 336 65 362 Q67 388 69 400 Q65 411 72 415 Q87 417 91 408 Q89 396 89 382 Q93 352 93 330 Q97 312 98.5 290 L100 236 Z';

const FRONT: Shape[] = [
  p(null, 'M90 50 Q92 58 98 69 L96 71 Q89 62 87 54 Z'),
  p('trapecio', 'M87 61 Q79 68 62 74 Q75 76 88 72 Z'),
  p('hombros', 'M62 75 Q47 79 43 97 Q42 111 46 121 Q55 108 65 98 Q71 86 62 75 Z'),
  p('pecho', 'M69 78 Q86 74 99.3 78 L99.3 91 Q84 91 65 92 Q65 84 69 78 Z'),
  p('pecho', 'M65 94 Q84 93 99.3 93 L99.3 117 Q86 124 73 119 Q63 113 61 104 Q62 98 65 94 Z'),
  p('biceps', 'M46 125 Q40 140 40 156 Q44 168 52 166 Q58 149 60 129 Q54 120 46 125 Z'),
  p('biceps', 'M40 158 Q38 166 40 172 L47 169 Q43 166 40 158 Z'),
  p('antebrazos', 'M40 172 Q34 191 31 212 Q32 219 36 219 Q40 196 46 174 Z'),
  p('antebrazos', 'M48 174 Q45 196 38 220 Q43 222 45 216 Q51 196 55 175 Q52 170 48 174 Z'),
  p('core', 'M65 121 L74 125 L72 129 L65 127 Z'),
  p('core', 'M65 130 L75 134 L73 138 L66 136 Z'),
  p('core', 'M66 139 L76 143 L74 147 L67 145 Z'),
  p('core', 'M68 149 Q78 148 85 152 L85 194 Q78 199 72 195 Q66 178 68 149 Z'),
  { m: 'core', t: 'r', x: 87, y: 122, w: 12.3, h: 17, rx: 4 },
  { m: 'core', t: 'r', x: 87, y: 141, w: 12.3, h: 17, rx: 4 },
  { m: 'core', t: 'r', x: 87, y: 160, w: 12.3, h: 18, rx: 4 },
  p('core', 'M87 180 L99.3 180 L99.3 212 Q92 210 89 198 Z'),
  p('cuadriceps', 'M64 205 Q70 207 72 213 Q68 221 63 226 Q61 215 64 205 Z'),
  p('cuadriceps', 'M63 228 Q70 222 75 224 Q79 262 80 300 Q72 304 66 292 Q59 258 63 228 Z'),
  p('cuadriceps', 'M78 222 Q86 224 90 232 Q93 266 90 296 Q85 301 82 296 Q79 260 78 222 Z'),
  p('cuadriceps', 'M70 212 Q74 212 77 217 Q87 258 95 300 Q93 305 90 303 Q81 262 70 212 Z'),
  p('cuadriceps', 'M85 213 Q95 217 99.3 222 L99.3 244 Q98 258 96 268 Q92 240 86 222 Z'),
  p('cuadriceps', 'M94 274 Q99 290 97 308 Q91 314 86 310 Q91 298 94 274 Z'),
  { m: null, t: 'e', cx: 85, cy: 318, rx: 8, ry: 7.5 },
  p('gemelos', 'M70 330 Q72 325 76 329 Q74 350 74 372 L70 380 Q66 352 70 330 Z'),
  p('gemelos', 'M78 328 Q82 336 82 352 Q80 372 82 389 L78 391 Q76 370 76 348 Q76 336 78 328 Z'),
  p('gemelos', 'M84 330 Q92 342 92 366 Q90 384 86 390 Q84 360 84 330 Z'),
];

const FRONT_FIBERS = [
  'M50 92 Q55 104 52 116 M56 86 Q61 98 60 108 M45 100 Q47 110 47 118',
  'M70 82 L98 81 M68 87 L98 86',
  'M66 100 L98 97 M68 106 L98 104 M71 112 L96 112',
  'M50 128 Q48 148 48 165',
  'M71 156 L84 168 M71 166 L84 178 M73 177 L84 188',
  'M70 236 Q71 266 74 294 M84 232 L86 250 M85 256 L86 286',
];

const BACK: Shape[] = [
  p('hombros', 'M62 79 Q47 82 43 98 Q43 112 46 120 Q57 104 69 92 Q70 84 62 79 Z'),
  p('espalda', 'M72 93 Q84 90 91 102 L92 112 Q82 114 72 110 Q66 103 72 93 Z'),
  p('espalda', 'M70 112 Q81 116 90 116 Q87 123 77 124 Q70 120 70 112 Z'),
  p('espalda', 'M68 124 Q84 127 95 133 L97 176 Q88 186 78 188 Q71 166 66 141 Q65 130 68 124 Z'),
  p('espalda', 'M93 134 L99.3 138 L99.3 205 Q94 205 90 199 Q87 168 93 134 Z'),
  p('triceps', 'M46 124 Q40 140 40 158 Q46 168 54 164 Q60 147 62 126 Q54 118 46 124 Z'),
  p('antebrazos', 'M40 171 Q34 191 31 212 Q32 219 36 219 Q40 196 46 173 Z'),
  p('antebrazos', 'M48 173 Q45 196 38 220 Q43 222 45 216 Q51 196 55 174 Q52 169 48 173 Z'),
  p('gluteos', 'M69 197 Q78 193 87 197 Q81 205 72 211 Q67 205 69 197 Z'),
  p('gluteos', 'M74 211 Q86 201 99.3 207 L99.3 248 Q86 254 74 246 Q67 232 68 218 Z'),
  p('isquios', 'M69 254 Q77 258 82 258 Q82 290 81 311 Q75 313 73 305 Q67 284 69 254 Z'),
  p('isquios', 'M84 258 Q90 258 94 256 Q94 290 91 311 Q87 313 84 309 Q84 284 84 258 Z'),
  p('isquios', 'M96 254 Q99.3 258 99.3 268 L98 292 Q95 272 96 254 Z'),
  { m: null, t: 'e', cx: 84, cy: 318, rx: 9, ry: 5.5 },
  p('gemelos', 'M71 326 Q66 340 68 360 Q72 372 81 370 Q83 346 81 326 Q77 320 71 326 Z'),
  p('gemelos', 'M84 326 Q93 334 93 356 Q89 372 85 372 Q83 350 84 326 Z'),
  p('gemelos', 'M69 364 Q73 376 77 383 L86 383 Q90 376 92 362 Q87 374 82 374 Q73 374 69 364 Z'),
];

const BACK_FIBERS = [
  'M50 92 Q56 102 56 112 M56 86 Q62 96 63 104',
  'M74 98 L89 106 M73 104 L90 110',
  'M70 134 Q84 150 94 158 M70 146 Q82 162 93 170 M73 160 Q82 172 90 180',
  'M51 132 Q50 148 50 162 M50 150 Q54 146 58 150',
  'M76 222 L96 238 M74 232 L94 246',
  'M76 330 Q74 346 76 364 M88 332 Q90 348 88 366',
];

/** Trapecio visto por detrás (pieza central, no se refleja) */
const BACK_TRAP = 'M100 52 L113 63 Q132 71 139 78 Q119 86 109 104 L100 134 L91 104 Q81 86 61 78 Q68 71 87 63 Z';
const BACK_TRAP_FIBERS = 'M100 58 L100 132 M88 66 L70 77 M112 66 L130 77 M96 84 L76 80 M104 84 L124 80 M98 108 L90 92 M102 108 L110 92';

export const BODY_COLORS = {
  body: '#2B2B30',
  seam: '#17171A',
  levels: ['#3A3A41', '#4A3210', '#8A5A14', '#F5A524', '#FFD58F'],
};

/** Nivel de color (0-4) a partir de las series semanales */
export const levelForSets = (sets: number) => (sets <= 0 ? 0 : sets < 5 ? 1 : sets < 10 ? 2 : sets < 15 ? 3 : 4);

export const LEVEL_LEGEND = ['0', '1-4', '5-9', '10-14', '15+'];

type Levels = Partial<Record<MuscleGroup, number>>;

function shapeSvg(s: Shape, fill: string, extra: string) {
  const data = s.m ? ` data-muscle="${s.m}"` : '';
  if (s.t === 'p') return `<path d="${s.d}" fill="${fill}"${data}${extra}/>`;
  if (s.t === 'r') return `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="${s.rx}" fill="${fill}"${data}${extra}/>`;
  return `<ellipse cx="${s.cx}" cy="${s.cy}" rx="${s.rx}" ry="${s.ry}" fill="${fill}"${data}${extra}/>`;
}

/**
 * SVG de una vista ("front" o "back"), 200×424.
 * levels: nivel 0-4 por músculo. selected: músculo resaltado con borde.
 */
export function bodyViewSvg(view: 'front' | 'back', levels: Levels, opts: { selected?: MuscleGroup | null; width?: number; height?: number; label?: string } = {}) {
  const { body, seam } = BODY_COLORS;
  const color = (m: MuscleGroup | null) => (m ? BODY_COLORS.levels[Math.max(0, Math.min(4, levels[m] ?? 0))] : body);
  const shapes = view === 'front' ? FRONT : BACK;
  const fibers = view === 'front' ? FRONT_FIBERS : BACK_FIBERS;
  const half = (mirror: boolean) => {
    const parts = shapes.map((s) => {
      const sel = s.m && opts.selected === s.m;
      const extra = sel ? ' stroke="#F4F4F5" stroke-width="2"' : '';
      return shapeSvg(s, color(s.m), extra);
    });
    const fib = `<g fill="none" stroke="${seam}" stroke-opacity="0.55" stroke-width="0.8" stroke-linecap="round" pointer-events="none">${fibers
      .map((d) => `<path d="${d}"/>`)
      .join('')}</g>`;
    const g = `<g stroke="${seam}" stroke-width="1.1" stroke-linejoin="round">${parts.join('')}${fib}</g>`;
    return mirror ? `<g transform="translate(200 0) scale(-1 1)">${g}</g>` : g;
  };
  const sil = `<path d="${SILHOUETTE}" fill="${body}" stroke="${body}" stroke-width="3" stroke-linejoin="round"/>`;
  let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 424" width="${opts.width ?? 200}" height="${opts.height ?? 424}"${
    opts.label ? ` role="img" aria-label="${opts.label}"` : ' aria-hidden="true"'
  }>`;
  out += sil + `<g transform="translate(200 0) scale(-1 1)">${sil}</g>`;
  out += `<ellipse cx="100" cy="31" rx="18" ry="23" fill="${body}"/>`;
  out += half(false) + half(true);
  if (view === 'front') {
    out += `<path d="M86 112 Q93 108 100 110 Q107 108 114 112" fill="none" stroke="${seam}" stroke-opacity="0.7" stroke-width="1"/>`;
  } else {
    const sel = opts.selected === 'trapecio' ? ' stroke="#F4F4F5" stroke-width="2"' : ` stroke="${seam}" stroke-width="1.1"`;
    out += `<path d="${BACK_TRAP}" fill="${color('trapecio')}" data-muscle="trapecio" stroke-linejoin="round"${sel}/>`;
    out += `<path d="${BACK_TRAP_FIBERS}" fill="none" stroke="${seam}" stroke-opacity="0.55" stroke-width="0.8" stroke-linecap="round" pointer-events="none"/>`;
  }
  return out + '</svg>';
}
