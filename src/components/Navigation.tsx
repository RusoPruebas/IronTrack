import React, { useEffect, useState } from 'react';
import { ActiveWorkout } from '../types/gym';

export type NavTab = 'routines' | 'history' | 'exercises' | 'friends' | 'tools' | 'analytics' | 'more';

// Pestañas que viven dentro de "Más"
export const MORE_TABS: NavTab[] = ['more', 'exercises', 'tools'];

interface NavigationProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  activeWorkout: ActiveWorkout | null;
  onOpenActiveWorkout: () => void;
  onOpenBackupModal: () => void;
  onStartEmptyWorkout: () => void;
  /** Avisos pendientes por pestaña (solicitudes, retos...) */
  badges?: Partial<Record<NavTab, number>>;
}

const sw = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

/** Iconos de la barra inferior (trazo más grueso en la pestaña activa) */
export const NavIcon: React.FC<{ id: NavTab; active: boolean }> = ({ id, active }) => {
  const w = active ? 2 : 1.8;
  const p = { width: 24, height: 24, viewBox: '0 0 24 24', 'aria-hidden': true as const };
  switch (id) {
    case 'routines':
      return <svg {...p} {...sw} strokeWidth={w}><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11" /></svg>;
    case 'history':
      return <svg {...p} {...sw} strokeWidth={w}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>;
    case 'analytics':
      return <svg {...p} {...sw} strokeWidth={w}><path d="M5 19V11M11 19V5M17 19v-6" /></svg>;
    case 'friends':
      return (
        <svg {...p} {...sw} strokeWidth={w}>
          <circle cx="9" cy="8.5" r="3.5" />
          <path d="M2.5 20c.8-3.4 3.4-5.5 6.5-5.5s5.7 2.1 6.5 5.5M16 5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.6.8 2.6 2.6 3 5.2" />
        </svg>
      );
    default:
      return (
        <svg {...p} fill="currentColor">
          <circle cx="5.5" cy="12" r="1.7" />
          <circle cx="12" cy="12" r="1.7" />
          <circle cx="18.5" cy="12" r="1.7" />
        </svg>
      );
  }
};

const NAV_ITEMS: { id: NavTab; label: string }[] = [
  { id: 'routines', label: 'Rutinas' },
  { id: 'history', label: 'Historial' },
  { id: 'analytics', label: 'Progreso' },
  { id: 'friends', label: 'Amigos' },
  { id: 'more', label: 'Más' },
];

const fmtElapsed = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};

export const Navigation: React.FC<NavigationProps> = ({ currentTab, onSelectTab, activeWorkout, onOpenActiveWorkout, badges = {} }) => {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!activeWorkout) return;
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - activeWorkout.startTime) / 1000)));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [activeWorkout]);

  const isActiveItem = (id: NavTab) => currentTab === id || (id === 'more' && MORE_TABS.includes(currentTab));
  const doneSets = activeWorkout?.exercises.reduce((n, e) => n + e.sets.filter((s) => s.completed).length, 0) ?? 0;
  const totalSets = activeWorkout?.exercises.reduce((n, e) => n + e.sets.length, 0) ?? 0;

  return (
    <>
      {/* Ordenador: barra superior sencilla */}
      <header className="hidden md:flex sticky top-0 z-30 h-14 bg-neutral-950/90 backdrop-blur border-b border-neutral-800 px-6 items-center justify-between">
        <span className="font-bold text-base tracking-tight text-white flex items-center gap-2">
          <img src="/icon.svg" alt="" className="w-7 h-7 rounded-lg" />
          IronTrack
        </span>
        <nav className="flex items-center gap-1">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`h-9 px-3 rounded-lg text-sm font-medium transition-colors ${
                isActiveItem(item.id) ? 'text-amber-400 bg-neutral-900' : 'text-neutral-400 hover:text-white'
              }`}
            >
              {item.label}
              {(badges[item.id] || 0) > 0 && (
                <span className="ml-1.5 inline-block min-w-4 h-4 px-1 rounded-full bg-[#F25C54] text-white text-[10px] font-bold leading-4 text-center">
                  {badges[item.id]}
                </span>
              )}
            </button>
          ))}
        </nav>
      </header>

      {/* Entreno minimizado: barra fina encima de la navegación */}
      {activeWorkout && (
        <button
          type="button"
          onClick={onOpenActiveWorkout}
          className="animate-sheet fixed z-40 left-3 right-3 md:left-auto md:right-6 md:w-96 md:bottom-6 h-14 px-3 rounded-2xl bg-neutral-800 border border-neutral-700 shadow-2xl flex items-center gap-3 text-left overflow-hidden"
          style={{ bottom: typeof window !== 'undefined' && window.innerWidth < 768 ? 'calc(5.5rem + env(safe-area-inset-bottom))' : undefined }}
        >
          <span
            aria-hidden="true"
            className="absolute left-0 bottom-0 h-[3px] bg-amber-400"
            style={{ width: totalSets ? `${Math.round((doneSets / totalSets) * 100)}%` : '0%' }}
          />
          <span className="w-9 h-9 rounded-xl bg-amber-400 text-neutral-950 flex items-center justify-center shrink-0">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M7 4.5v15l13-7.5z" />
            </svg>
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold text-white truncate">{activeWorkout.title || 'Entreno en curso'}</span>
            <span className="block text-xs text-neutral-400 tnum">
              {fmtElapsed(elapsed)} · {doneSets}/{totalSets} series
            </span>
          </span>
          <span className="text-[13px] font-bold text-amber-400 shrink-0 pr-1">Volver</span>
        </button>
      )}

      {/* Móvil: barra inferior */}
      <nav
        aria-label="Navegación principal"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-neutral-950 border-t border-[#1F1F22] grid grid-cols-5 px-2"
        style={{ height: 'calc(3.75rem + env(safe-area-inset-bottom))', paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {NAV_ITEMS.map((item) => {
          const active = isActiveItem(item.id);
          const badge = badges[item.id] || 0;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] ${
                active ? 'text-amber-400 font-semibold' : 'text-neutral-500 font-medium'
              }`}
            >
              <span className="relative">
                <NavIcon id={item.id} active={active} />
                {badge > 0 && (
                  <span className="absolute -top-1 -right-2.5 min-w-4 h-4 px-1 rounded-full bg-[#F25C54] text-white text-[10px] font-bold leading-4 text-center">
                    {badge}
                  </span>
                )}
              </span>
              {item.label}
            </button>
          );
        })}
      </nav>
    </>
  );
};
