import { mascotSvg } from '../Mascot/mascotSvg';
import { MONTHS, stageName, WrappedData } from '../../utils/wrapped';

/**
 * Imagen para compartir el resumen (1080 × 1350, formato historia/post).
 * Se dibuja como SVG y se pasa a PNG con un canvas. Solo usa fuentes del sistema
 * porque un SVG dentro de una imagen no carga fuentes de internet.
 */

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmtDec = (n: number) => (Math.round(n * 10) / 10).toLocaleString('es-ES');
const fmtInt = (n: number) => Math.round(n).toLocaleString('es-ES');
const SANS = "Inter, Roboto, 'Segoe UI', system-ui, sans-serif";
const COND = "'Barlow Condensed', 'Roboto Condensed', 'Arial Narrow', sans-serif-condensed, sans-serif";

const fit = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1) + '…' : s);

export function buildShareSvg(d: WrappedData, name: string, yearTitle?: string): string {
  const W = 1080;
  const H = 1350;
  const P = 64;
  const when = d.period.kind === 'year' ? `${d.period.year}` : `${MONTHS[d.period.month!]} ${d.period.year}`;
  const stats: [string, string][] = [
    [String(d.days), d.days === 1 ? 'día entrenado' : 'días entrenados'],
    [d.volume >= 1000 ? `${fmtDec(d.volume / 1000)} t` : `${fmtInt(d.volume)} kg`, 'levantadas'],
    [String(d.recordCount), d.recordCount === 1 ? 'récord' : 'récords'],
    [String(d.streakEnd), d.streakEnd === 1 ? 'semana de racha' : 'semanas de racha'],
  ];
  const cellW = (W - P * 2 - 28) / 2;
  const cellH = 220;
  const gridY = 470;
  const cells = stats
    .map(([v, l], i) => {
      const x = P + (i % 2) * (cellW + 28);
      const y = gridY + Math.floor(i / 2) * (cellH + 28);
      return `<rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" rx="44" fill="#0B0B0C" fill-opacity="0.1"/>
<text x="${x + 40}" y="${y + 128}" font-family="${COND}" font-size="112" font-weight="800" fill="#0B0B0C">${esc(v)}</text>
<text x="${x + 40}" y="${y + 180}" font-family="${SANS}" font-size="36" font-weight="600" fill="#3A2A08">${esc(l)}</text>`;
    })
    .join('\n');

  const mascot = mascotSvg(d.stageEnd, 'happy', 200).replace('<svg ', `<svg x="${W - P - 220 + 10}" y="${P + 10}" `);

  const star = d.star
    ? `<rect x="${P}" y="${H - P - 200}" width="${W - P * 2}" height="200" rx="44" fill="#0B0B0C"/>
<text x="${P + 48}" y="${H - P - 122}" font-family="${SANS}" font-size="34" font-weight="600" fill="#A1A1AA">Ejercicio estrella</text>
<text x="${P + 48}" y="${H - P - 62}" font-family="${SANS}" font-size="50" font-weight="700" fill="#F4F4F5">${esc(fit(d.star.name, d.star.last1rm > 0 ? 22 : 32))}</text>
${
  d.star.last1rm > 0
    ? `<text x="${W - P - 48}" y="${H - P - 74}" text-anchor="end" font-family="${COND}" font-size="96" font-weight="800" fill="#F5A524">${d.star.last1rm} kg</text>
<text x="${W - P - 48}" y="${H - P - 160}" text-anchor="end" font-family="${SANS}" font-size="28" font-weight="600" fill="#A1A1AA">1RM estimado</text>`
    : ''
}`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#F5A524"/>
<text x="${P}" y="${P + 40}" font-family="${SANS}" font-size="34" font-weight="800" letter-spacing="5" fill="#0B0B0C">IRONTRACK · ${esc(when.toUpperCase())}</text>
<text x="${P}" y="${P + 150}" font-family="${SANS}" font-size="92" font-weight="800" letter-spacing="-2" fill="#0B0B0C">${esc(fit(name || 'Mi resumen', 14))}</text>
<text x="${P}" y="${P + 215}" font-family="${SANS}" font-size="40" font-weight="600" fill="#3A2A08">Mancuerna ${esc(stageName(d.stageEnd))}</text>
<rect x="${W - P - 220}" y="${P}" width="220" height="220" rx="52" fill="#0B0B0C"/>
${mascot}
<text x="${P}" y="${gridY - 50}" font-family="${SANS}" font-size="44" font-weight="700" fill="#0B0B0C">${d.period.kind === 'year' ? (yearTitle ? esc(`Mi título del año: ${yearTitle}`) : 'Mi año en el gimnasio') : 'Mi mes en el gimnasio'}</text>
${cells}
${star}
</svg>`;
}
