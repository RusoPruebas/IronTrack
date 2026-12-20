import React, { useMemo, useState } from 'react';
import { ChevronLeft, Plus, Trash2 } from 'lucide-react';
import { BodyEntry } from '../../types/gym';
import { storage } from '../../utils/storage';
import { Sheet } from '../ui/Sheet';
import { haptics } from '../../utils/haptics';

type Metric = 'weight' | 'waist' | 'chest' | 'arm' | 'thigh';
const METRICS: { key: Metric; label: string; unit: string }[] = [
  { key: 'weight', label: 'Peso', unit: 'kg' },
  { key: 'waist', label: 'Cintura', unit: 'cm' },
  { key: 'chest', label: 'Pecho', unit: 'cm' },
  { key: 'arm', label: 'Brazo', unit: 'cm' },
  { key: 'thigh', label: 'Muslo', unit: 'cm' },
];

const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString('es-ES');
const fmtDate = (t: number) => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
const num = (v: string) => {
  const n = parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : undefined;
};

/** Más › Peso y medidas */
export const BodyLogModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [log, setLog] = useState<BodyEntry[]>(() => storage.getBodyLog());
  const [metric, setMetric] = useState<Metric>('weight');
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<Record<Metric, string>>({ weight: '', waist: '', chest: '', arm: '', thigh: '' });
  const [delId, setDelId] = useState<string | null>(null);

  const info = METRICS.find((m) => m.key === metric)!;
  const points = useMemo(
    () =>
      log
        .filter((e) => typeof e[metric] === 'number')
        .map((e) => ({ t: e.date, v: e[metric] as number }))
        .sort((a, b) => a.t - b.t),
    [log, metric]
  );
  const profileWeight = storage.getUserProfile().bodyWeight;
  const last = points[points.length - 1];
  const first = points[0];
  const monthAgo = [...points].reverse().find((p) => p.t <= Date.now() - 30 * 86400000);
  const diff = (a?: { v: number }, b?: { v: number }) => (a && b ? Math.round((a.v - b.v) * 10) / 10 : null);
  const d30 = diff(last, monthAgo);
  const dAll = points.length > 1 ? diff(last, first) : null;

  const openAdd = () => {
    const latest = log[0];
    setForm({
      weight: String(latest?.weight ?? profileWeight ?? '').replace('.', ','),
      waist: '',
      chest: '',
      arm: '',
      thigh: '',
    });
    setAdding(true);
  };

  const save = () => {
    const entry: BodyEntry = { id: `body_${Date.now().toString(36)}`, date: Date.now() };
    METRICS.forEach((m) => {
      const v = num(form[m.key]);
      if (v !== undefined) entry[m.key] = v;
    });
    if (METRICS.every((m) => entry[m.key] === undefined)) return;
    // Si ya hay una entrada de hoy, se junta con ella
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const sameDay = log.find((e) => e.date >= today.getTime());
    storage.saveBodyEntry(sameDay ? { ...sameDay, ...entry, id: sameDay.id, date: Date.now() } : entry);
    setLog(storage.getBodyLog());
    setAdding(false);
    haptics.success();
  };

  // Gráfica
  const W = 320;
  const H = 150;
  const chart = (() => {
    if (points.length < 2) return null;
    const vs = points.map((p) => p.v);
    let lo = Math.min(...vs);
    let hi = Math.max(...vs);
    if (hi - lo < 2) {
      lo -= 1;
      hi += 1;
    }
    const t0 = points[0].t;
    const t1 = points[points.length - 1].t;
    const x = (t: number) => (t1 === t0 ? W / 2 : 8 + ((t - t0) / (t1 - t0)) * (W - 16));
    const y = (v: number) => 10 + (1 - (v - lo) / (hi - lo)) * (H - 30);
    return { xy: points.map((p) => [x(p.t), y(p.v)] as const), lo, hi, t0, t1 };
  })();

  return (
    <div className="fixed inset-0 z-50 bg-neutral-950 overflow-y-auto animate-screen">
      <div
        className="max-w-lg mx-auto px-4 space-y-5"
        style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top))', paddingBottom: 'calc(6rem + env(safe-area-inset-bottom))' }}
      >
        <button onClick={onClose} className="h-11 -ml-1 flex items-center gap-0.5 text-neutral-400 text-[15px]">
          <ChevronLeft className="w-5 h-5" />
          Más
        </button>
        <div className="space-y-1">
          <h1 className="screen-title">Peso y medidas</h1>
          <p className="text-sm leading-5 text-neutral-400">Tu peso se usa para los rangos y el porcentaje de fuerza.</p>
        </div>

        <div role="tablist" aria-label="Medida" className="flex gap-1.5 overflow-x-auto -mx-1 px-1">
          {METRICS.map((m) => (
            <button
              key={m.key}
              role="tab"
              aria-selected={metric === m.key}
              onClick={() => setMetric(m.key)}
              className={`shrink-0 h-9 px-3.5 rounded-full text-[13px] font-semibold ${metric === m.key ? 'bg-white text-neutral-950' : 'bg-neutral-900 text-neutral-300'}`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <section className="p-4 bg-neutral-900 rounded-[20px] space-y-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <span className="block text-xs text-neutral-500">{last ? `Último · ${fmtDate(last.t)}` : metric === 'weight' ? 'Peso del perfil' : 'Sin datos'}</span>
              <span className="font-mono text-[44px] leading-[48px] font-bold text-white">
                {last ? fmt(last.v) : metric === 'weight' && profileWeight ? fmt(profileWeight) : '—'}
                <span className="text-lg text-neutral-400 font-sans font-medium"> {info.unit}</span>
              </span>
            </div>
            <div className="text-right space-y-0.5 pb-1">
              {d30 !== null && (
                <span className="block text-[13px] text-neutral-400">
                  30 días: <b className="text-white">{d30 > 0 ? '+' : ''}{fmt(d30)}</b>
                </span>
              )}
              {dAll !== null && (
                <span className="block text-[13px] text-neutral-400">
                  Desde el inicio: <b className="text-white">{dAll > 0 ? '+' : ''}{fmt(dAll)}</b>
                </span>
              )}
            </div>
          </div>
          {chart ? (
            <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Evolución de ${info.label.toLowerCase()}`}>
              <line x1="0" y1={H - 18} x2={W} y2={H - 18} stroke="#2A2A2E" strokeWidth="1" />
              <polyline points={chart.xy.map((p) => p.join(',')).join(' ')} fill="none" stroke="#F5A524" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
              {chart.xy.map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r={i === chart.xy.length - 1 ? 4.5 : 2.5} fill="#F5A524" />
              ))}
              <text x="4" y={H - 4} fontSize="10" fill="#8B8B93">
                {fmtDate(chart.t0)}
              </text>
              <text x={W - 4} y={H - 4} fontSize="10" fill="#8B8B93" textAnchor="end">
                {fmtDate(chart.t1)}
              </text>
            </svg>
          ) : (
            <p className="text-sm text-neutral-500">Apunta al menos dos días para ver la gráfica.</p>
          )}
        </section>

        {log.length > 0 && (
          <section className="space-y-2">
            <h2 className="section-label px-1">Registros</h2>
            <div className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
              {log.slice(0, 30).map((e) => (
                <div key={e.id} className="px-4 py-3 flex items-center gap-3">
                  <span className="w-16 shrink-0 text-[13px] text-neutral-400">{fmtDate(e.date)}</span>
                  <span className="flex-1 min-w-0 text-[14px] text-white truncate">
                    {METRICS.filter((m) => e[m.key] !== undefined)
                      .map((m) => `${m.key === 'weight' ? '' : m.label + ' '}${fmt(e[m.key]!)} ${m.unit}`)
                      .join(' · ')}
                  </span>
                  {delId === e.id ? (
                    <button
                      onClick={() => {
                        storage.deleteBodyEntry(e.id);
                        setLog(storage.getBodyLog());
                        setDelId(null);
                      }}
                      className="h-8 px-2.5 rounded-lg bg-[#F25C54] text-neutral-950 text-xs font-bold"
                    >
                      Borrar
                    </button>
                  ) : (
                    <button onClick={() => setDelId(e.id)} aria-label="Borrar registro" className="w-8 h-8 flex items-center justify-center text-neutral-500">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <div className="fixed left-0 right-0 bottom-0 px-4" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
        <button
          onClick={openAdd}
          className="max-w-lg mx-auto w-full h-[52px] rounded-[14px] bg-amber-400 text-neutral-950 text-base font-bold flex items-center justify-center gap-2"
        >
          <Plus className="w-5 h-5" />
          Apuntar hoy
        </button>
      </div>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Apuntar hoy" subtitle="Rellena lo que quieras; las medidas son opcionales">
        <div className="space-y-3">
          {METRICS.map((m) => (
            <label key={m.key} className="flex items-center justify-between gap-3">
              <span className="text-[15px] text-white">{m.label}</span>
              <span className="flex items-center gap-2">
                <input
                  inputMode="decimal"
                  value={form[m.key]}
                  onChange={(e) => setForm({ ...form, [m.key]: e.target.value })}
                  placeholder="—"
                  aria-label={`${m.label} en ${m.unit}`}
                  className="w-24 h-11 px-3 rounded-[12px] bg-neutral-800 text-white text-right font-mono text-lg outline-none focus:ring-1 focus:ring-amber-400"
                />
                <span className="w-6 text-sm text-neutral-500">{m.unit}</span>
              </span>
            </label>
          ))}
          <button onClick={save} className="w-full h-12 rounded-[14px] bg-amber-400 text-neutral-950 font-bold">
            Guardar
          </button>
        </div>
      </Sheet>
    </div>
  );
};
