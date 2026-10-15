import React, { useEffect, useRef, useState } from 'react';

// Colores de las gráficas (tema oscuro de la app).
// MARK: ámbar validado contra la superficie oscura (contraste ≥ 3:1, dentro de la banda de luminosidad).
export const CHART = {
  mark: '#d97706',
  markSoft: 'rgba(217, 119, 6, 0.12)',
  surface: '#171717', // neutral-900, fondo de las tarjetas
  grid: '#262626', // un paso por encima de la superficie
  axisText: '#737373', // texto apagado
};

/** Ancho real del contenedor (las gráficas se adaptan al móvil) */
export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(el.getBoundingClientRect().width);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/** Marcas del eje Y redondas (0, 25, 50, 75, 100...) */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (max <= min) max = min + 1;
  const span = max - min;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) || 10 * mag;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.001; v += step) ticks.push(Math.round(v * 1000) / 1000);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

interface TooltipProps {
  x: number;
  y: number;
  containerWidth: number;
  title: string;
  lines: string[];
}

const Tooltip: React.FC<TooltipProps> = ({ x, y, containerWidth, title, lines }) => {
  const w = 168;
  const left = Math.min(Math.max(0, x - w / 2), Math.max(0, containerWidth - w));
  return (
    <div
      className="absolute z-10 pointer-events-none rounded-xl border border-neutral-700 bg-neutral-950/95 px-2.5 py-2 shadow-xl"
      style={{ left, top: Math.max(0, y - 8), width: w, transform: 'translateY(-100%)' }}
      role="status"
    >
      <p className="text-[11px] font-semibold text-neutral-400">{title}</p>
      {lines.map((l, i) => (
        <p key={i} className={`text-xs tabular-nums ${i === 0 ? 'font-bold text-white' : 'text-neutral-300'}`}>
          {l}
        </p>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Columnas (una serie)
// ---------------------------------------------------------------------------

export interface BarDatum {
  key: string;
  axisLabel: string;
  value: number;
  tooltipTitle: string;
  tooltipLines: string[];
}

export const BarChart: React.FC<{
  data: BarDatum[];
  height?: number;
  formatTick: (v: number) => string;
  ariaLabel: string;
}> = ({ data, height = 190, formatTick, ariaLabel }) => {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);

  const padL = 38;
  const padR = 6;
  const padT = 10;
  const padB = 22;
  const innerW = Math.max(0, width - padL - padR);
  const innerH = height - padT - padB;
  const max = Math.max(...data.map((d) => d.value), 0);
  const ticks = niceTicks(0, max || 1, 3);
  const top = ticks[ticks.length - 1];
  const slot = data.length > 0 ? innerW / data.length : 0;
  const barW = Math.max(2, Math.min(24, slot - 2)); // 2px de aire entre barras como mínimo
  const y = (v: number) => padT + innerH - (v / top) * innerH;
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(innerW / 44))));

  const pick = (clientX: number) => {
    const el = ref.current;
    if (!el || slot === 0) return;
    const x = clientX - el.getBoundingClientRect().left - padL;
    const i = Math.floor(x / slot);
    setActive(i >= 0 && i < data.length ? i : null);
  };

  const a = active !== null ? data[active] : null;

  return (
    <div ref={ref} className="relative w-full select-none" style={{ height }}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={ariaLabel}
          onPointerMove={(e) => pick(e.clientX)}
          onPointerDown={(e) => pick(e.clientX)}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
          style={{ touchAction: 'pan-y' }}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={width - padR} y1={y(t)} y2={y(t)} stroke={CHART.grid} strokeWidth={1} />
              <text x={padL - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={10} fill={CHART.axisText}>
                {formatTick(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = padL + slot * i + slot / 2;
            const h = Math.max(0, padT + innerH - y(d.value));
            const x0 = cx - barW / 2;
            const r = Math.min(4, barW / 2, h);
            const yTop = padT + innerH - h;
            const path =
              h <= 0
                ? ''
                : `M${x0},${padT + innerH} V${yTop + r} Q${x0},${yTop} ${x0 + r},${yTop} H${x0 + barW - r} Q${x0 + barW},${yTop} ${x0 + barW},${yTop + r} V${padT + innerH} Z`;
            return (
              <g key={d.key}>
                {active === i && (
                  <rect x={padL + slot * i} y={padT} width={slot} height={innerH} fill="rgba(255,255,255,0.04)" />
                )}
                {path && <path d={path} fill={CHART.mark} opacity={active === null || active === i ? 1 : 0.55} />}
                {i % labelEvery === 0 && (
                  <text x={cx} y={height - 6} textAnchor="middle" fontSize={10} fill={CHART.axisText}>
                    {d.axisLabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
      {a && active !== null && (
        <Tooltip
          x={padL + slot * active + slot / 2}
          y={y(a.value)}
          containerWidth={width}
          title={a.tooltipTitle}
          lines={a.tooltipLines}
        />
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Línea en el tiempo (una serie) con área suave y puntos
// ---------------------------------------------------------------------------

export interface LinePoint {
  x: number; // timestamp
  y: number;
  tooltipTitle: string;
  tooltipLines: string[];
}

export const LineChart: React.FC<{
  points: LinePoint[];
  height?: number;
  formatTick: (v: number) => string;
  formatX: (t: number) => string;
  endLabel?: string;
  ariaLabel: string;
}> = ({ points, height = 200, formatTick, formatX, endLabel, ariaLabel }) => {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);

  const padL = 38;
  const padR = endLabel ? 44 : 10;
  const padT = 12;
  const padB = 22;
  const innerW = Math.max(0, width - padL - padR);
  const innerH = height - padT - padB;

  const ys = points.map((p) => p.y);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const pad = (maxY - minY) * 0.15 || maxY * 0.1 || 1;
  const ticks = niceTicks(Math.max(0, minY - pad), maxY + pad, 3);
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const minX = points[0]?.x ?? 0;
  const maxX = points[points.length - 1]?.x ?? 1;
  const spanX = maxX - minX || 1;
  const px = (t: number) => (points.length === 1 ? padL + innerW / 2 : padL + ((t - minX) / spanX) * innerW);
  const py = (v: number) => padT + innerH - ((v - lo) / (hi - lo || 1)) * innerH;

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${px(p.x)},${py(p.y)}`).join(' ');
  const area =
    points.length > 1
      ? `${line} L${px(points[points.length - 1].x)},${padT + innerH} L${px(points[0].x)},${padT + innerH} Z`
      : '';

  const xTicks = (() => {
    if (points.length === 0) return [] as number[];
    if (points.length === 1) return [points[0].x];
    const n = Math.max(2, Math.min(4, Math.floor(innerW / 70)));
    return Array.from({ length: n }, (_, i) => minX + (spanX * i) / (n - 1));
  })();

  const pick = (clientX: number) => {
    const el = ref.current;
    if (!el || points.length === 0) return;
    const x = clientX - el.getBoundingClientRect().left;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(px(p.x) - x) < Math.abs(px(points[best].x) - x)) best = i;
    });
    setActive(best);
  };

  const a = active !== null ? points[active] : null;
  const last = points[points.length - 1];

  return (
    <div ref={ref} className="relative w-full select-none" style={{ height }}>
      {width > 0 && points.length > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={ariaLabel}
          onPointerMove={(e) => pick(e.clientX)}
          onPointerDown={(e) => pick(e.clientX)}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
          style={{ touchAction: 'pan-y' }}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={padL + innerW} y1={py(t)} y2={py(t)} stroke={CHART.grid} strokeWidth={1} />
              <text x={padL - 6} y={py(t)} dy="0.32em" textAnchor="end" fontSize={10} fill={CHART.axisText}>
                {formatTick(t)}
              </text>
            </g>
          ))}
          {xTicks.map((t, i) => (
            <text
              key={i}
              x={px(t)}
              y={height - 6}
              textAnchor={i === 0 && xTicks.length > 1 ? 'start' : i === xTicks.length - 1 && xTicks.length > 1 ? 'end' : 'middle'}
              fontSize={10}
              fill={CHART.axisText}
            >
              {formatX(t)}
            </text>
          ))}
          {area && <path d={area} fill={CHART.markSoft} />}
          {points.length > 1 && (
            <path d={line} fill="none" stroke={CHART.mark} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          )}
          {a && (
            <line x1={px(a.x)} x2={px(a.x)} y1={padT} y2={padT + innerH} stroke="#525252" strokeWidth={1} />
          )}
          {points.map((p, i) => (
            <circle
              key={i}
              cx={px(p.x)}
              cy={py(p.y)}
              r={active === i ? 6 : points.length > 30 ? 3 : 4}
              fill={CHART.mark}
              stroke={CHART.surface}
              strokeWidth={2}
            />
          ))}
          {endLabel && last && (
            <text x={px(last.x) + 8} y={py(last.y)} dy="0.32em" fontSize={11} fontWeight={700} fill="#e5e5e5">
              {endLabel}
            </text>
          )}
        </svg>
      )}
      {a && active !== null && (
        <Tooltip x={px(a.x)} y={py(a.y)} containerWidth={width} title={a.tooltipTitle} lines={a.tooltipLines} />
      )}
    </div>
  );
};
