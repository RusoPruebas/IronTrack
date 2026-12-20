import React, { useEffect, useMemo, useState } from 'react';
import { X, Share2 } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { storage } from '../../utils/storage';
import {
  buildWrapped,
  buildYearExtras,
  markWrappedSeen,
  MONTHS,
  periodKey,
  periodName,
  periodTitle,
  previousPeriod,
  stageName,
  volumeComparison,
  WrappedData,
  WrappedPeriod,
} from '../../utils/wrapped';
import { MascotArt } from '../Mascot/Mascot';
import { useMe, useOverview } from '../Friends/friendsStore';
import { buildShareSvg } from './shareImage';
import { saveImageFile, svgToPng } from '../../utils/widgetBridge';
import { haptics } from '../../utils/haptics';

type SlideKey = 'days' | 'kg' | 'best' | 'hours' | 'star' | 'pct' | 'evo' | 'mascot' | 'title' | 'share';
const MONTH_SLIDES: SlideKey[] = ['days', 'kg', 'star', 'mascot', 'share'];
const YEAR_SLIDES: SlideKey[] = ['days', 'kg', 'best', 'hours', 'star', 'pct', 'evo', 'mascot', 'title', 'share'];
const fmtInt = (n: number) => Math.round(n).toLocaleString('es-ES');
const fmtDec = (n: number) => (Math.round(n * 10) / 10).toLocaleString('es-ES');

export function fmtKg(kg: number): { value: string; unit: string } {
  if (kg >= 100000) return { value: fmtDec(kg / 1000), unit: 't' };
  return { value: fmtInt(kg), unit: 'kg' };
}

const Bars: React.FC<{ cur: number; total: number; dark?: boolean; title: string; onClose: () => void }> = ({ cur, total, dark, title, onClose }) => (
  <div className="space-y-3">
    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className="h-[3px] rounded-full"
          style={{ background: i <= cur ? (dark ? '#0B0B0C' : '#F4F4F5') : dark ? 'rgba(11,11,12,0.22)' : '#3A3A40' }}
        />
      ))}
    </div>
    <div className="flex items-center justify-between">
      <span className={`flex items-center gap-2 text-[13px] font-semibold ${dark ? 'text-neutral-950' : 'text-white'}`}>
        <span className={`w-[26px] h-[26px] rounded-lg flex items-center justify-center ${dark ? 'bg-neutral-950' : 'bg-amber-400'}`}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={dark ? '#F5A524' : '#0B0B0C'} strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11" />
          </svg>
        </span>
        {title}
      </span>
      <button
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        aria-label="Cerrar"
        className={`w-11 h-11 -mr-2.5 flex items-center justify-center ${dark ? 'text-neutral-950' : 'text-white'}`}
      >
        <X className="w-[22px] h-[22px]" />
      </button>
    </div>
  </div>
);

const Car: React.FC = () => (
  <svg width="30" height="20" viewBox="0 0 30 20" fill="none" stroke="#0B0B0C" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 13.5V11l3-5h12l5 5h3.5a1.5 1.5 0 0 1 1.5 1.5v1" />
    <circle cx="8.5" cy="14.5" r="2.5" fill="#0B0B0C" />
    <circle cx="21.5" cy="14.5" r="2.5" fill="#0B0B0C" />
  </svg>
);

const Kicker: React.FC<{ children: React.ReactNode; dark?: boolean }> = ({ children, dark }) => (
  <p className={`text-[13px] font-bold tracking-[0.12em] uppercase ${dark ? 'text-[#3A2A08]' : 'text-amber-400'}`}>{children}</p>
);

/** Historia de 5 pantallas con el resumen del mes o del año */
export const WrappedModal: React.FC<{ period: WrappedPeriod; onClose: () => void }> = ({ period, onClose }) => {
  const history = useMemo(() => storage.getWorkoutHistory(), []);
  const d: WrappedData = useMemo(() => buildWrapped(history, period), [history, period]);
  const me = useMe();
  const overview = useOverview();
  const [slide, setSlide] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const isYear = period.kind === 'year';
  const profile = useMemo(() => storage.getUserProfile(), []);
  const y = useMemo(() => (isYear ? buildYearExtras(history, period.year, profile) : null), [isYear, history, period.year, profile]);
  // Pantallas: las del año solo si hay datos para ellas
  const slides = useMemo(
    () =>
      (isYear ? YEAR_SLIDES : MONTH_SLIDES).filter(
        (k) => !(k === 'pct' && !y?.percentiles.length) && !(k === 'evo' && !y?.evolution.length) && !(k === 'best' && y?.bestMonth == null)
      ),
    [isYear, y]
  );
  const SLIDES = slides.length;
  const label = periodName(period);
  const prevLabel = periodName(previousPeriod(period));

  useEffect(() => {
    markWrappedSeen(period);
  }, [period]);

  // Puesto entre amigos (solo mes; los que tengan la 2.3)
  const rank = useMemo(() => {
    if (isYear || !overview?.friends?.length) return null;
    const key = periodKey(period);
    const others = overview.friends
      .map((f) => ({
        name: f.display_name || f.username,
        days: f.summary?.monthKey === key ? f.summary.monthDays : f.summary?.prevMonthKey === key ? f.summary.prevMonthDays : undefined,
      }))
      .filter((f): f is { name: string; days: number } => typeof f.days === 'number');
    if (others.length === 0) return null;
    const pos = 1 + others.filter((f) => f.days > d.days).length;
    const leader = others.sort((a, b) => b.days - a.days)[0];
    return { pos, total: others.length + 1, leader: leader.days > d.days ? leader : null };
  }, [overview, period, d.days, isYear]);

  const go = (dir: 1 | -1) => {
    setSlide((s) => Math.min(SLIDES - 1, Math.max(0, s + dir)));
    haptics.tap();
  };

  const onTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button,a')) return;
    const x = e.clientX / window.innerWidth;
    if (x < 0.3) go(-1);
    else if (slide < SLIDES - 1) go(1);
  };

  const share = async (mode: 'share' | 'downloads') => {
    setBusy(true);
    setMsg(null);
    try {
      const svg = buildShareSvg(d, me?.display_name || me?.username || '', y?.title.name);
      const png = await svgToPng(svg, 1080, 1350);
      const name = `irontrack-${periodKey(period)}.png`;
      if (Capacitor.isNativePlatform()) {
        const r = await saveImageFile(name, png, mode);
        if (r?.saved === 'gallery') setMsg('Guardada en tu galería (IronTrack).');
        else if (r?.saved === 'downloads') setMsg('Guardada en Descargas.');
      } else {
        const blob = await (await fetch(png)).blob();
        const file = new File([blob], name, { type: 'image/png' });
        const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
        if (mode === 'share' && nav.share && nav.canShare?.({ files: [file] })) {
          await nav.share({ files: [file], title: periodTitle(period) });
        } else {
          const a = document.createElement('a');
          a.href = png;
          a.download = name;
          a.click();
          setMsg('Imagen descargada.');
        }
      }
    } catch (e) {
      const m = String((e as Error)?.message || '');
      if (!/abort|cancel/i.test(m)) setMsg('No se pudo crear la imagen.');
    } finally {
      setBusy(false);
    }
  };

  const daysDiff = d.days - d.daysPrev;
  const diffText = d.daysPrev === 0 ? '' : daysDiff > 0 ? `${daysDiff} más que en ${prevLabel}.` : daysDiff < 0 ? `${-daysDiff} menos que en ${prevLabel}.` : `Igual que en ${prevLabel}.`;
  const kg = fmtKg(d.volume);
  const cmp = volumeComparison(d.volume);
  const volPctRaw = d.volumePrev > 0 ? Math.round(((d.volume - d.volumePrev) / d.volumePrev) * 100) : null;
  // Si el periodo anterior casi no tiene datos, el % no dice nada
  const volPct = volPctRaw !== null && Math.abs(volPctRaw) <= 300 ? volPctRaw : null;
  const maxBucket = Math.max(1, ...d.buckets.map((b) => b.volume));
  const cur = slides[slide];
  const amber = cur === 'kg' || cur === 'hours';

  return (
    <div
      className="fixed inset-0 z-[80] overflow-hidden select-none"
      style={{ background: amber ? '#F5A524' : '#0B0B0C', color: amber ? '#0B0B0C' : '#F4F4F5' }}
      onClick={onTap}
      role="dialog"
      aria-label={periodTitle(period)}
    >
      <div
        className="h-full max-w-lg mx-auto flex flex-col px-5"
        style={{ paddingTop: 'calc(0.75rem + env(safe-area-inset-top))', paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}
      >
        <Bars cur={slide} total={SLIDES} dark={amber} title={periodTitle(period)} onClose={onClose} />

        <div key={slide} className="flex-1 min-h-0 overflow-y-auto animate-screen pt-6 space-y-5">
          {cur === 'days' && (
            <>
              <div className="px-1 space-y-1">
                <Kicker>{isYear ? `Año ${period.year}` : `${MONTHS[period.month!]} ${period.year}`}</Kicker>
                <h1 className="text-[30px] leading-9 font-extrabold tracking-tight">Has entrenado</h1>
                <div className="flex items-baseline gap-2.5 -mt-1.5">
                  <span className="font-mono text-[168px] leading-[150px] font-extrabold text-amber-400 tracking-tight">{d.days}</span>
                  <span className="text-[30px] font-extrabold">{d.days === 1 ? 'día' : 'días'}</span>
                </div>
                <p className="text-[15px] leading-[22px] text-neutral-300">
                  {fmtDec(d.perWeek)} por semana. {diffText && <b className="text-white">{diffText}</b>}
                </p>
              </div>
              {isYear ? <YearMonths data={d} /> : <MonthCalendar data={d} />}
            </>
          )}

          {cur === 'kg' && (
            <>
              <div className="px-1 space-y-1.5">
                <Kicker dark>Kilos levantados</Kicker>
                <h1 className="text-[30px] leading-9 font-extrabold tracking-tight">{isYear ? 'Este año has movido' : 'Este mes has movido'}</h1>
                <span className="block font-mono text-[96px] leading-[92px] font-extrabold tracking-tight">
                  {kg.value} {kg.unit}
                </span>
                <p className="text-[17px] leading-6 font-semibold">
                  Es como levantar{' '}
                  <b className="font-extrabold">
                    {cmp.n.toLocaleString('es-ES')} {cmp.what}
                  </b>
                  .
                </p>
              </div>
              {cmp.icon === 'car' && cmp.n > 0 && (
                <div aria-hidden="true" className="grid grid-cols-8 gap-y-2 px-1">
                  {Array.from({ length: Math.min(40, cmp.n) }, (_, i) => (
                    <span key={i} className="flex justify-center">
                      <Car />
                    </span>
                  ))}
                </div>
              )}
              <section aria-label={isYear ? 'Kilos por mes' : 'Kilos por semana'} className="p-4 rounded-[20px] space-y-3" style={{ background: 'rgba(11,11,12,0.08)' }}>
                <div className="flex items-baseline justify-between">
                  <h2 className="text-[15px] font-bold">{isYear ? 'Por mes' : 'Por semana'}</h2>
                  {volPct !== null && (
                    <span className="text-[13px] font-bold">
                      {volPct >= 0 ? '+' : ''}
                      {volPct} % que en {prevLabel}
                    </span>
                  )}
                </div>
                <div className="h-[120px] grid gap-2 items-end" style={{ gridTemplateColumns: `repeat(${d.buckets.length}, minmax(0, 1fr))` }}>
                  {d.buckets.map((b) => (
                    <div key={b.label} className="flex flex-col items-center gap-1.5 min-w-0">
                      {!isYear && <span className="font-mono text-[15px] font-bold">{fmtDec(b.volume / 1000)}t</span>}
                      <span className="w-full rounded-md bg-neutral-950" style={{ height: Math.max(3, Math.round((70 * b.volume) / maxBucket)) }} />
                      <span className="text-[11px] font-semibold text-[#3A2A08] truncate">{b.label}</span>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {cur === 'star' && (
            <>
              {d.star && (
                <>
                  <div className="px-1 space-y-1">
                    <Kicker>Tu ejercicio estrella</Kicker>
                    <h1 className="text-[36px] leading-[42px] font-extrabold tracking-tight">{d.star.name}</h1>
                    <p className="text-[15px] leading-[22px] text-neutral-300">
                      {d.star.sets} series en {d.star.sessions} {d.star.sessions === 1 ? 'entreno' : 'entrenos'}.
                    </p>
                  </div>
                  {d.star.points.length >= 2 && d.star.last1rm > 0 && <Spark star={d.star} />}
                </>
              )}
              <section aria-label="Récords" className="space-y-2">
                <div className="flex items-baseline justify-between px-1">
                  <h2 className="text-xl font-extrabold">
                    {d.recordCount === 0 ? 'Sin récords esta vez' : `${d.recordCount} ${d.recordCount === 1 ? 'récord batido' : 'récords batidos'}`}
                  </h2>
                  {d.recordCount > d.records.length && <span className="text-xs text-neutral-500">y {d.recordCount - d.records.length} más</span>}
                </div>
                {d.records.length > 0 ? (
                  <ul className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
                    {d.records.map((r) => (
                      <li key={r.name} className="grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 px-3.5 py-3">
                        <span className="w-9 h-9 rounded-[10px] bg-amber-950 text-amber-400 flex items-center justify-center">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3" />
                          </svg>
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[15px] font-semibold truncate">{r.name}</span>
                          <span className="block text-xs text-neutral-500">antes {r.before}</span>
                        </span>
                        <span className="font-mono text-lg font-bold text-amber-400 text-right">{r.after}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-1 text-sm text-neutral-400">El {isYear ? 'año' : 'mes'} que viene cae alguno: la sobrecarga te dirá cuándo subir.</p>
                )}
              </section>
            </>
          )}

          {cur === 'mascot' && (
            <>
              <div className="px-1 space-y-1">
                <Kicker>{d.stageEnd > d.stageStart ? 'Tu mancuerna ha crecido' : d.stageEnd < d.stageStart ? 'Tu mancuerna ha bajado' : 'Tu mancuerna'}</Kicker>
                <h1 className="text-[30px] leading-9 font-extrabold tracking-tight">
                  {d.streakEnd} {d.streakEnd === 1 ? 'semana seguida' : 'semanas seguidas'}
                </h1>
              </div>
              <div className="bg-neutral-900 rounded-[20px] px-2 py-3.5 grid grid-cols-[1fr_40px_1fr] items-center">
                {d.stageEnd !== d.stageStart ? (
                  <>
                    <figure className="flex flex-col items-center gap-1 opacity-55">
                      <MascotArt stage={d.stageStart} size={110} />
                      <figcaption className="text-[13px] font-semibold text-neutral-400">{stageName(d.stageStart)}</figcaption>
                    </figure>
                    <svg width="40" height="24" viewBox="0 0 40 24" fill="none" stroke="#8B8B93" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 12h30M26 4l8 8-8 8" />
                    </svg>
                    <figure className="flex flex-col items-center gap-1">
                      <MascotArt stage={d.stageEnd} size={140} />
                      <figcaption className="text-[15px] font-extrabold text-amber-400">{stageName(d.stageEnd)}</figcaption>
                    </figure>
                  </>
                ) : (
                  <figure className="col-span-3 flex flex-col items-center gap-1">
                    <MascotArt stage={d.stageEnd} size={140} mood={d.streakEnd === 0 ? 'sleeping' : 'happy'} />
                    <figcaption className="text-[15px] font-extrabold text-amber-400">{stageName(d.stageEnd)}</figcaption>
                  </figure>
                )}
              </div>
              {d.muscles.length > 0 && (
                <section aria-label="Músculos" className="p-4 bg-neutral-900 rounded-[20px] space-y-3">
                  <div className="flex items-baseline justify-between">
                    <h2 className="text-[17px] font-bold">Lo que más has trabajado</h2>
                    <span className="text-xs text-neutral-500">series</span>
                  </div>
                  {d.muscles.map((m) => (
                    <div key={m.name} className="grid grid-cols-[84px_minmax(0,1fr)_40px] items-center gap-2.5">
                      <span className="text-[15px] font-semibold">{m.name}</span>
                      <span className="h-2 rounded bg-neutral-800 overflow-hidden">
                        <span className="block h-2 rounded bg-amber-400" style={{ width: `${(m.sets / d.muscles[0].sets) * 100}%` }} />
                      </span>
                      <span className="text-right font-mono text-lg font-bold">{fmtInt(m.sets)}</span>
                    </div>
                  ))}
                  {d.weakest && (
                    <p className="pt-3 border-t border-neutral-800 text-sm leading-5 text-neutral-300">
                      Se te ha quedado corto: <b className="text-[#F27A73]">{d.weakest.name.toLowerCase()}</b>, {fmtInt(d.weakest.sets)} series en todo el {isYear ? 'año' : 'mes'}.
                    </p>
                  )}
                </section>
              )}
              {rank ? (
                <div className="px-4 py-3.5 bg-neutral-900 rounded-2xl flex items-center gap-3">
                  <span className="font-mono text-[34px] leading-[34px] font-extrabold text-amber-400">{rank.pos}º</span>
                  <span className="text-sm leading-5 text-neutral-300">
                    de {rank.total} amigos en días entrenados.{' '}
                    {rank.leader ? (
                      <>
                        <b className="text-white">{rank.leader.name}</b> te ganó por {rank.leader.days - d.days}.
                      </>
                    ) : (
                      <b className="text-white">Nadie entrenó más que tú.</b>
                    )}
                  </span>
                </div>
              ) : (
                d.favoriteHour !== null && (
                  <div className="px-4 py-3.5 bg-neutral-900 rounded-2xl flex items-center gap-3">
                    <span className="font-mono text-[30px] leading-[30px] font-extrabold text-amber-400">{String(d.favoriteHour).padStart(2, '0')}:00</span>
                    <span className="text-sm leading-5 text-neutral-300">
                      es tu hora favorita para entrenar. <b className="text-white">{fmtDec(d.minutes / 60)} horas</b> en total.
                    </span>
                  </div>
                )
              )}
            </>
          )}

          {cur === 'best' && y && y.bestMonth !== null && (
            <>
              <div className="px-1 space-y-1">
                <Kicker>Tu mejor mes</Kicker>
                <h1 className="font-mono text-[80px] leading-[80px] font-extrabold tracking-tight capitalize">{MONTHS[y.bestMonth]}</h1>
                <p className="text-[15px] leading-[22px] text-neutral-300">
                  {y.months[y.bestMonth].days} días entrenados y {fmtDec(y.months[y.bestMonth].volume / 1000)} t levantadas.
                </p>
              </div>
              <section aria-label="Días por mes" className="px-3.5 pt-4 pb-3 bg-neutral-900 rounded-[20px]">
                <div className="h-[150px] grid grid-cols-12 gap-1.5 items-end">
                  {y.months.map((m, i) => {
                    const top = i === y.bestMonth;
                    const max = Math.max(1, ...y.months.map((x) => x.days));
                    return (
                      <div key={i} className="flex flex-col items-center gap-1.5 min-w-0">
                        <span className={`font-mono text-[13px] font-bold ${top ? 'text-amber-400' : 'text-neutral-500'}`}>{m.days || ''}</span>
                        <span className={`w-full rounded ${top ? 'bg-amber-400' : 'bg-neutral-800'}`} style={{ height: Math.max(3, Math.round((100 * m.days) / max)) }} />
                        <span className={`text-[11px] uppercase ${top ? 'text-white font-bold' : 'text-neutral-500'}`}>{MONTHS[i][0]}</span>
                      </div>
                    );
                  })}
                </div>
              </section>
              {y.bestWeek && (
                <section aria-label="Tu mejor semana" className="p-4 bg-neutral-900 rounded-[20px] space-y-3">
                  <div>
                    <span className="block text-xs font-bold tracking-[0.08em] uppercase text-neutral-500">Tu mejor semana</span>
                    <span className="block text-xl font-extrabold">
                      Del {new Date(y.bestWeek.start).getDate()} al {new Date(y.bestWeek.start + 6 * 86400000).getDate()} de{' '}
                      {MONTHS[new Date(y.bestWeek.start + 6 * 86400000).getMonth()]}
                    </span>
                    <span className="block text-sm text-neutral-400">
                      {y.bestWeek.workouts} {y.bestWeek.workouts === 1 ? 'entreno' : 'entrenos'} · {fmtDec(y.bestWeek.volume / 1000)} t
                    </span>
                  </div>
                  <div className="grid grid-cols-7">
                    {'LMXJVSD'.split('').map((l, i) => (
                      <span key={i} className="flex flex-col items-center gap-1.5">
                        <span className="text-[11px] text-neutral-500">{l}</span>
                        <span className={`w-[30px] h-[30px] rounded-[9px] ${y.bestWeek!.days[i] ? 'bg-amber-400' : 'bg-neutral-800'}`} />
                      </span>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {cur === 'hours' && y && (
            <>
              <div className="px-1 space-y-1">
                <Kicker dark>Tiempo en el gimnasio</Kicker>
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-[140px] leading-[130px] font-extrabold tracking-tight">{y.hours}</span>
                  <span className="text-[30px] font-extrabold">{y.hours === 1 ? 'hora' : 'horas'}</span>
                </div>
                {y.hours >= 2 && (
                  <p className="text-[17px] leading-6 font-semibold">
                    Es como ver <b className="font-extrabold">{Math.round(y.hours / 2)} películas</b> seguidas.
                  </p>
                )}
              </div>
              {y.hours >= 2 && (
                <div aria-hidden="true" className="grid grid-cols-8 gap-y-2 px-1">
                  {Array.from({ length: Math.min(48, Math.round(y.hours / 2)) }, (_, i) => (
                    <span key={i} className="flex justify-center">
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0B0B0C" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="5" width="18" height="14" rx="2" />
                        <path d="M7 5v14M17 5v14M3 9.5h4M3 14.5h4M17 9.5h4M17 14.5h4" />
                      </svg>
                    </span>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    [String(y.workouts), y.workouts === 1 ? 'entreno' : 'entrenos'],
                    [`${y.avgMinutes} min`, 'de media'],
                    [d.favoriteHour !== null ? `${String(d.favoriteHour).padStart(2, '0')}:00` : '—', 'tu hora'],
                  ] as [string, string][]
                ).map(([v, l]) => (
                  <div key={l} className="p-3 rounded-[14px]" style={{ background: 'rgba(11,11,12,0.1)' }}>
                    <span className="block font-mono text-[26px] leading-7 font-extrabold">{v}</span>
                    <span className="block text-xs font-semibold text-[#3A2A08]">{l}</span>
                  </div>
                ))}
              </div>
            </>
          )}

          {cur === 'pct' && y && y.percentiles.length > 0 && (() => {
            const [top, ...rest] = [...y.percentiles].sort((a, b) => b.pct - a.pct);
            const W = 300;
            const H = 110;
            const pts = Array.from({ length: 61 }, (_, i) => {
              const x = i / 60;
              return [x * W, H - 6 - Math.exp(-((x - 0.5) ** 2) / (2 * 0.16 ** 2)) * (H - 18)] as const;
            });
            const mx = (top.pct / 100) * W;
            const near = pts.reduce((b, p) => (Math.abs(p[0] - mx) < Math.abs(b[0] - mx) ? p : b));
            const area = `M0,${H} ${pts.filter((p) => p[0] <= mx).map((p) => `L${p[0]},${p[1]}`).join(' ')} L${mx},${near[1]} L${mx},${H} Z`;
            return (
              <>
                <div className="px-1 space-y-0.5">
                  <Kicker>{top.name}</Kicker>
                  <h1 className="text-[28px] leading-[34px] font-extrabold tracking-tight">Levantas más que el</h1>
                  <span className="block font-mono text-[140px] leading-[128px] font-extrabold text-amber-400 tracking-tight">{top.pct} %</span>
                  <p className="text-[15px] leading-[22px] text-neutral-300">
                    de {profile.gender === 'female' ? 'las mujeres' : 'los hombres'} de tu peso que entrenan.{' '}
                    {top.pct >= 50 && <b className="text-white">Solo {100 - top.pct} de cada 100 te superan.</b>}
                  </p>
                </div>
                <figure className="px-4">
                  <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Curva de la población con tu marca en el ${top.pct} %`}>
                    <path d={area} fill="#F5A524" fillOpacity="0.25" />
                    <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="#4A4A52" strokeWidth="2" />
                    <line x1={mx} y1={near[1]} x2={mx} y2={H} stroke="#F5A524" strokeWidth="2.5" />
                    <circle cx={mx} cy={near[1]} r="6" fill="#F5A524" stroke="#0B0B0C" strokeWidth="2" />
                  </svg>
                  <figcaption className="flex justify-between mt-1 text-[11px] text-neutral-500">
                    <span>Menos fuerza</span>
                    <span className="text-amber-400 font-bold">Tú</span>
                    <span>Más fuerza</span>
                  </figcaption>
                </figure>
                {rest.length > 0 && (
                  <section aria-label="Otros básicos" className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
                    {rest.map((r) => (
                      <div key={r.name} className="grid grid-cols-[minmax(0,1fr)_120px_48px] items-center gap-2.5 px-4 py-3">
                        <span className="text-[15px] font-semibold">{r.name}</span>
                        <span className="h-2 rounded bg-neutral-800 overflow-hidden">
                          <span className="block h-2 rounded bg-amber-400" style={{ width: `${r.pct}%` }} />
                        </span>
                        <span className="text-right font-mono text-lg font-bold">{r.pct} %</span>
                      </div>
                    ))}
                  </section>
                )}
                <p className="px-1 text-[11px] leading-4 text-neutral-500">Estimación con tablas de fuerza según tu peso corporal y sexo, como en los rangos.</p>
              </>
            );
          })()}

          {cur === 'evo' && y && y.evolution.length > 0 && (() => {
            const max = Math.max(...y.evolution.map((e) => Math.max(e.from, e.to)));
            const gain = y.evolution.reduce((t, e) => t + (e.to - e.from), 0);
            const base = y.evolution.reduce((t, e) => t + e.from, 0);
            return (
              <>
                <div className="px-1 space-y-1">
                  <Kicker>Tu evolución</Kicker>
                  <h1 className="text-[30px] leading-9 font-extrabold tracking-tight">Del principio al final del año</h1>
                  <p className="text-[15px] leading-[22px] text-neutral-300">El peso máximo de tus básicos en tu primer mes y en el último.</p>
                </div>
                <section aria-label="Evolución de los básicos" className="bg-neutral-900 rounded-[20px] divide-y divide-neutral-800">
                  {y.evolution.map((e) => {
                    const diff = Math.round((e.to - e.from) * 10) / 10;
                    return (
                      <div key={e.name} className="px-4 py-3.5 space-y-2.5">
                        <div className="flex items-baseline justify-between">
                          <span className="text-base font-bold">{e.name}</span>
                          <span className={`text-sm font-bold ${diff > 0 ? 'text-[#3FB68B]' : diff < 0 ? 'text-[#F27A73]' : 'text-neutral-400'}`}>
                            {diff > 0 ? '+' : ''}
                            {fmtDec(diff)} kg{e.from > 0 && diff !== 0 ? ` · ${diff > 0 ? '+' : ''}${Math.round((diff / e.from) * 100)} %` : ''}
                          </span>
                        </div>
                        <div className="grid grid-cols-[52px_minmax(0,1fr)_56px] items-center gap-x-2 gap-y-1.5">
                          <span className="text-xs text-neutral-500">Antes</span>
                          <span className="h-2.5 rounded bg-neutral-800 overflow-hidden">
                            <span className="block h-2.5 rounded bg-neutral-600" style={{ width: `${(e.from / max) * 100}%` }} />
                          </span>
                          <span className="text-right font-mono text-lg font-bold text-neutral-400">{fmtDec(e.from)} kg</span>
                          <span className="text-xs font-semibold">Ahora</span>
                          <span className="h-2.5 rounded bg-neutral-800 overflow-hidden">
                            <span className="block h-2.5 rounded bg-amber-400" style={{ width: `${(e.to / max) * 100}%` }} />
                          </span>
                          <span className="text-right font-mono text-lg font-bold text-amber-400">{fmtDec(e.to)} kg</span>
                        </div>
                      </div>
                    );
                  })}
                </section>
                {gain > 0 && base > 0 && (
                  <div className="px-4 py-3.5 bg-neutral-900 rounded-2xl flex items-center gap-3">
                    <span className="font-mono text-[32px] leading-8 font-extrabold text-amber-400">+{fmtDec(gain)} kg</span>
                    <span className="text-sm leading-5 text-neutral-300">
                      {y.evolution.length > 1 ? `entre los ${y.evolution.length}. ` : ''}
                      <b className="text-white">Eres un {Math.round((gain / base) * 100)} % más fuerte.</b>
                    </span>
                  </div>
                )}
              </>
            );
          })()}

          {cur === 'title' && y && (
            <>
              <div className="flex flex-col items-center gap-1.5 text-center px-2">
                <Kicker>Tu título del año</Kicker>
                <MascotArt stage={d.stageEnd} size={120} />
                <h1 className="font-mono text-[54px] leading-[54px] font-extrabold uppercase tracking-tight">{y.title.name}</h1>
                <p className="mt-1.5 text-xl leading-7 font-semibold">«{y.title.phrase}»</p>
              </div>
              <ul className="px-4 py-1 bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
                {y.title.reasons.map(([v, l]) => (
                  <li key={l} className="flex items-center gap-2.5 py-2.5">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#3FB68B" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                    <span className="text-[15px] text-neutral-300">
                      <b className="font-mono text-xl text-white">{v}</b> {l}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-center text-[17px] font-bold text-amber-400">{period.year + 1} no sabe lo que le espera.</p>
            </>
          )}

          {cur === 'share' && (
            <>
              <h1 className="px-1 text-[26px] leading-8 font-extrabold tracking-tight">
                {isYear ? `Tu ${period.year}` : `Tu ${label}`}, en una imagen
              </h1>
              <ShareCard data={d} name={me?.display_name || me?.username || ''} />
            </>
          )}
        </div>

        {cur === 'share' ? (
          <div className="pt-4 space-y-2.5">
            {msg && <p className="text-center text-[13px] text-neutral-400">{msg}</p>}
            <button
              disabled={busy}
              onClick={() => share('share')}
              className="w-full h-[52px] rounded-[14px] bg-amber-400 text-neutral-950 text-base font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Share2 className="w-5 h-5" />
              {busy ? 'Creando imagen…' : 'Compartir'}
            </button>
            <div className="grid grid-cols-2 gap-2.5">
              <button disabled={busy} onClick={() => share('downloads')} className="h-12 rounded-[14px] bg-neutral-800 text-white text-[15px] font-semibold disabled:opacity-60">
                Guardar imagen
              </button>
              <button onClick={() => setSlide(0)} className="h-12 rounded-[14px] bg-neutral-800 text-white text-[15px] font-semibold">
                Ver otra vez
              </button>
            </div>
          </div>
        ) : (
          <p className={`pt-3 text-center text-xs font-medium ${amber ? 'text-[#3A2A08]' : 'text-neutral-500'}`}>Toca para seguir</p>
        )}
      </div>
    </div>
  );
};

const MonthCalendar: React.FC<{ data: WrappedData }> = ({ data }) => {
  const { year, month } = data.period;
  const first = new Date(year, month!, 1);
  const offset = (first.getDay() + 6) % 7;
  const daysIn = new Date(year, month! + 1, 0).getDate();
  const on = new Set(data.dayList.map((t) => new Date(t).getDate()));
  return (
    <section aria-label={`Días entrenados: ${data.days}`} className="p-3.5 bg-neutral-900 rounded-[20px] grid grid-cols-7 gap-[5px]">
      {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((l) => (
        <span key={l} className="text-[11px] font-semibold text-neutral-500 text-center">
          {l}
        </span>
      ))}
      {Array.from({ length: offset }, (_, i) => (
        <span key={`e${i}`} />
      ))}
      {Array.from({ length: daysIn }, (_, i) => (
        <span
          key={i}
          className={`h-[34px] rounded-[9px] flex items-center justify-center text-xs ${on.has(i + 1) ? 'bg-amber-400 text-neutral-950 font-bold' : 'bg-[#1A1A1D] text-neutral-600'}`}
        >
          {i + 1}
        </span>
      ))}
    </section>
  );
};

const YearMonths: React.FC<{ data: WrappedData }> = ({ data }) => {
  const per = new Array(12).fill(0);
  data.dayList.forEach((t) => per[new Date(t).getMonth()]++);
  const max = Math.max(1, ...per);
  return (
    <section aria-label="Días por mes" className="p-4 bg-neutral-900 rounded-[20px]">
      <div className="h-[150px] grid grid-cols-12 gap-1.5 items-end">
        {per.map((n, i) => (
          <div key={i} className="flex flex-col items-center gap-1.5">
            <span className="font-mono text-[13px] font-bold">{n || ''}</span>
            <span className="w-full rounded bg-amber-400" style={{ height: Math.max(3, Math.round((100 * n) / max)), opacity: n ? 1 : 0.25 }} />
            <span className="text-[10px] text-neutral-500 uppercase">{MONTHS[i][0]}</span>
          </div>
        ))}
      </div>
    </section>
  );
};

const Spark: React.FC<{ star: NonNullable<WrappedData['star']> }> = ({ star }) => {
  const W = 300;
  const H = 64;
  const pts = star.points;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(1, max - min);
  const xy = pts.map((v, i) => [Math.round((i * W) / (pts.length - 1)), Math.round(H - 4 - ((v - min) / span) * (H - 12))]);
  const last = xy[xy.length - 1];
  const gain = star.last1rm - star.first1rm;
  return (
    <section aria-label="1RM estimado" className="p-4 bg-neutral-900 rounded-[20px] space-y-2.5">
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] text-neutral-400">1RM estimado</span>
        <span className="text-[13px] text-neutral-400">
          <span className="font-mono text-[22px] font-bold text-white">
            {star.first1rm} → {star.last1rm} kg
          </span>{' '}
          {gain !== 0 && <span className={`font-bold ${gain > 0 ? 'text-[#3FB68B]' : 'text-[#F27A73]'}`}>{gain > 0 ? `+${gain}` : gain}</span>}
        </span>
      </div>
      <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`1RM de ${star.first1rm} a ${star.last1rm} kilos`} className="overflow-visible">
        <polyline points={xy.map((p) => p.join(',')).join(' ')} fill="none" stroke="#F5A524" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <circle cx={last[0]} cy={last[1]} r="5" fill="#F5A524" stroke="#141416" strokeWidth="2" />
      </svg>
    </section>
  );
};

/** La tarjeta que se ve en pantalla (la imagen se dibuja igual en shareImage.ts) */
const ShareCard: React.FC<{ data: WrappedData; name: string }> = ({ data, name }) => {
  const stats: [string, string][] = [
    [String(data.days), data.days === 1 ? 'día' : 'días'],
    [data.volume >= 1000 ? `${fmtDec(data.volume / 1000)} t` : `${fmtInt(data.volume)} kg`, 'levantadas'],
    [String(data.recordCount), data.recordCount === 1 ? 'récord' : 'récords'],
    [String(data.streakEnd), data.streakEnd === 1 ? 'semana de racha' : 'semanas de racha'],
  ];
  return (
    <figure aria-label="Imagen para compartir" className="mx-auto w-full max-w-[342px] aspect-[4/5] p-5 bg-amber-400 text-neutral-950 rounded-3xl flex flex-col gap-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="block text-[11px] font-extrabold tracking-[0.14em] uppercase">IronTrack · {data.period.kind === 'year' ? data.period.year : `${MONTHS[data.period.month!]} ${data.period.year}`}</span>
          <span className="block text-[28px] leading-8 font-extrabold tracking-tight truncate">{name || 'Mi resumen'}</span>
          <span className="block text-[13px] font-semibold text-[#3A2A08]">Mancuerna {stageName(data.stageEnd)}</span>
        </div>
        <span className="w-[76px] h-[76px] shrink-0 rounded-[18px] bg-neutral-950 flex items-center justify-center overflow-hidden">
          <MascotArt stage={data.stageEnd} size={70} />
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {stats.map(([v, l]) => (
          <div key={l} className="p-3 rounded-[14px]" style={{ background: 'rgba(11,11,12,0.1)' }}>
            <span className="block font-mono text-[32px] leading-[34px] font-extrabold">{v}</span>
            <span className="block text-xs font-semibold text-[#3A2A08]">{l}</span>
          </div>
        ))}
      </div>
      {data.star && (
        <div className="mt-auto px-3.5 py-3 bg-neutral-950 text-white rounded-[14px] flex items-center justify-between gap-2">
          <span className="min-w-0">
            <span className="block text-[11px] font-semibold text-neutral-400">Ejercicio estrella</span>
            <span className="block text-[15px] font-bold truncate">{data.star.name}</span>
          </span>
          {data.star.last1rm > 0 && (
            <span className="shrink-0 text-right">
              <span className="block text-[10px] font-semibold text-neutral-400">1RM estimado</span>
              <span className="block font-mono text-[26px] leading-7 font-extrabold text-amber-400">{data.star.last1rm} kg</span>
            </span>
          )}
        </div>
      )}
    </figure>
  );
};
