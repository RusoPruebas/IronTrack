import React, { useState } from 'react';
import { ChevronLeft, Moon } from 'lucide-react';
import { RoutineTemplate } from '../../types/gym';
import { storage } from '../../utils/storage';
import { DAY_NAMES, getPlan, savePlan, WeekPlan, weekdayIndex } from '../../utils/schedule';
import { notificationService } from '../../utils/notificationService';
import { widgetBridge } from '../../utils/widgetBridge';
import { Sheet } from '../ui/Sheet';
import { estimateMinutes } from './RoutineDetailModal';

interface Props {
  routines: RoutineTemplate[];
  onClose: () => void;
  onChanged: () => void;
}

/** Pantalla "Tu semana": qué rutina toca cada día */
export const WeekPlanModal: React.FC<Props> = ({ routines, onClose, onChanged }) => {
  const usable = routines.filter((r) => r.exercises.length > 0);
  const [plan, setPlan] = useState<Omit<WeekPlan, 'updatedAt'>>(() => {
    const p = getPlan();
    return p ? { days: p.days.map((id) => (id && usable.some((r) => r.id === id) ? id : null)), missed: p.missed } : { days: Array(7).fill(null), missed: 'shift' };
  });
  const [pickDay, setPickDay] = useState<number | null>(null);
  const [settings, setSettings] = useState(() => storage.getSettings());
  const today = weekdayIndex();

  const commit = (next: Omit<WeekPlan, 'updatedAt'>) => {
    setPlan(next);
    savePlan(next);
    notificationService.scheduleDailyReminder().catch(() => {});
    widgetBridge.syncWidgetData();
    onChanged();
  };

  const setDay = (day: number, id: string | null) => {
    const days = [...plan.days];
    days[day] = id;
    commit({ ...plan, days });
    setPickDay(null);
  };

  const saveSettings = async (patch: Partial<typeof settings>) => {
    const updated = { ...settings, ...patch };
    setSettings(updated);
    storage.saveSettings(updated);
    if (updated.notificationsEnabled) {
      if (patch.notificationsEnabled) await notificationService.requestPermission();
      await notificationService.scheduleDailyReminder();
    } else {
      await notificationService.cancelAll();
    }
  };

  const byId = (id: string | null) => (id ? usable.find((r) => r.id === id) : undefined);
  const planned = plan.days.filter(Boolean).length;
  const preview = byId(plan.days[today]) || byId(plan.days.find(Boolean) || null);

  return (
    <div className="fixed inset-0 z-50 bg-neutral-950 overflow-y-auto animate-screen">
      <div
        className="max-w-lg mx-auto px-4 space-y-5"
        style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top))', paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
      >
        <button onClick={onClose} className="h-11 -ml-1 flex items-center gap-0.5 text-neutral-400 text-[15px]">
          <ChevronLeft className="w-5 h-5" />
          Rutinas
        </button>
        <div className="space-y-1.5">
          <h1 className="screen-title">Tu semana</h1>
          <p className="text-sm leading-5 text-neutral-400">
            Elige qué rutina toca cada día. Los días sin rutina son de descanso y no te llega el aviso.
          </p>
        </div>

        <div className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
          {DAY_NAMES.map((name, i) => {
            const r = byId(plan.days[i]);
            return (
              <button
                key={name}
                onClick={() => setPickDay(i)}
                aria-label={`${name}: ${r ? r.title : 'descanso'}. Cambiar`}
                className="w-full min-h-[52px] px-4 flex items-center justify-between gap-3 text-left active:bg-neutral-800/60 first:rounded-t-2xl last:rounded-b-2xl"
              >
                <span className="flex items-center gap-2 shrink-0">
                  <span className="text-[15px] font-semibold text-white">{name}</span>
                  {i === today && <span className="px-1.5 py-0.5 rounded-md bg-amber-950 text-amber-400 text-[11px] font-bold">Hoy</span>}
                </span>
                <span className={`flex items-center gap-2 min-w-0 text-[15px] ${r ? 'text-white font-semibold' : 'text-neutral-500'}`}>
                  {r && <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ backgroundColor: r.color || '#F5A524' }} />}
                  <span className="truncate">{r ? r.title : 'Descanso'}</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8B8B93" strokeWidth="2" strokeLinecap="round" className="shrink-0" aria-hidden="true">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </span>
              </button>
            );
          })}
        </div>

        {planned === 0 && (
          <p className="text-[13px] leading-5 text-neutral-500 px-1">
            Mientras no asignes ningún día, "Hoy toca" sigue el orden de tus rutinas como hasta ahora.
          </p>
        )}

        <section className="space-y-2">
          <h2 className="section-label px-1">Aviso</h2>
          <div className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold text-white">{planned ? 'Avisarme los días de entreno' : 'Recordatorio diario'}</span>
                <span className="block text-[13px] text-neutral-400">Solo si ese día aún no has entrenado</span>
              </span>
              <button
                role="switch"
                aria-checked={settings.notificationsEnabled}
                aria-label="Avisarme los días de entreno"
                onClick={() => saveSettings({ notificationsEnabled: !settings.notificationsEnabled })}
                className={`w-[51px] h-[31px] p-0.5 rounded-full shrink-0 flex transition-colors ${settings.notificationsEnabled ? 'bg-amber-400 justify-end' : 'bg-neutral-700 justify-start'}`}
              >
                <span className="w-[27px] h-[27px] rounded-full bg-white" />
              </button>
            </div>
            {settings.notificationsEnabled && (
              <label className="px-4 py-3 flex items-center justify-between gap-3">
                <span className="text-[15px] text-white">Hora</span>
                <input
                  type="time"
                  value={settings.notificationTime || '19:00'}
                  onChange={(e) => saveSettings({ notificationTime: e.target.value })}
                  className="bg-neutral-800 text-white font-mono text-[15px] px-3 h-9 rounded-[10px] outline-none focus:ring-1 focus:ring-amber-400"
                />
              </label>
            )}
          </div>
          {settings.notificationsEnabled && preview && (
            <div aria-label="Así se verá el aviso" className="px-3.5 py-3 bg-neutral-800/70 rounded-2xl grid grid-cols-[36px_1fr] gap-2.5 items-center">
              <span className="w-9 h-9 rounded-[10px] bg-amber-400 flex items-center justify-center">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0B0B0C" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                  <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11" />
                </svg>
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-bold text-white truncate">Hoy toca {preview.title}</span>
                <span className="block text-[13px] text-neutral-400 truncate">
                  {preview.exercises.length} ejercicios · unos {estimateMinutes(preview)} min
                </span>
              </span>
            </div>
          )}
        </section>

        {planned > 0 && (
          <section className="space-y-2">
            <h2 className="section-label px-1">Si un día no vas</h2>
            <div role="radiogroup" aria-label="Si un día no vas" className="grid grid-cols-2 p-[3px] bg-neutral-900 rounded-xl">
              {(
                [
                  ['shift', 'Pasa al día siguiente'],
                  ['keep', 'Se queda en su día'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  role="radio"
                  aria-checked={plan.missed === id}
                  onClick={() => commit({ ...plan, missed: id })}
                  className={`h-10 rounded-[9px] text-[13px] ${plan.missed === id ? 'bg-neutral-700 text-white font-semibold' : 'text-neutral-400'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-xs leading-[18px] text-neutral-500 px-1">
              {plan.missed === 'shift'
                ? 'Si el lunes no vas, el martes te tocará la rutina del lunes y el resto se recoloca. Cada lunes empieza de cero.'
                : 'Si un día no vas, esa rutina se pierde esa semana y al día siguiente toca la suya.'}
            </p>
          </section>
        )}
      </div>

      <Sheet open={pickDay !== null} onClose={() => setPickDay(null)} title={pickDay !== null ? DAY_NAMES[pickDay] : ''} subtitle="¿Qué toca este día?">
        <div className="bg-neutral-800/50 rounded-2xl divide-y divide-neutral-800 overflow-hidden">
          <button
            onClick={() => pickDay !== null && setDay(pickDay, null)}
            className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-neutral-800"
          >
            <Moon className="w-5 h-5 text-neutral-400" />
            <span className="flex-1 text-[15px] text-white">Descanso</span>
            {pickDay !== null && !plan.days[pickDay] && <span className="text-amber-400 text-sm font-bold">✓</span>}
          </button>
          {usable.map((r) => (
            <button
              key={r.id}
              onClick={() => pickDay !== null && setDay(pickDay, r.id)}
              className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-neutral-800"
            >
              <span className="w-1 h-8 rounded-full shrink-0" style={{ backgroundColor: r.color || '#F5A524' }} />
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold text-white truncate">{r.title}</span>
                <span className="block text-xs text-neutral-400">{r.exercises.length} ejercicios</span>
              </span>
              {pickDay !== null && plan.days[pickDay] === r.id && <span className="text-amber-400 text-sm font-bold">✓</span>}
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
};
