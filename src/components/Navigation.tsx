import React, { useState, useEffect } from 'react';
import {
  Dumbbell,
  CalendarCheck,
  BookOpen,
  Layers,
  TrendingUp,
  Play,
  Download,
  Flame,
  Timer,
  Award,
  Users,
  MoreHorizontal,
} from 'lucide-react';
import { ActiveWorkout } from '../types/gym';
import { storage } from '../utils/storage';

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

export const Navigation: React.FC<NavigationProps> = ({
  currentTab,
  onSelectTab,
  activeWorkout,
  onOpenActiveWorkout,
  onOpenBackupModal,
  onStartEmptyWorkout,
  badges = {},
}) => {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!activeWorkout) return;
    const interval = setInterval(() => {
      const sec = Math.floor((Date.now() - activeWorkout.startTime) / 1000);
      setElapsed(Math.max(0, sec));
    }, 1000);
    return () => clearInterval(interval);
  }, [activeWorkout]);

  const formatElapsed = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const navItems: { id: NavTab; label: string; icon: typeof Dumbbell }[] = [
    { id: 'routines', label: 'Rutinas', icon: Dumbbell },
    { id: 'history', label: 'Historial', icon: CalendarCheck },
    { id: 'analytics', label: 'Progreso', icon: TrendingUp },
    { id: 'friends', label: 'Amigos', icon: Users },
    { id: 'more', label: 'Más', icon: MoreHorizontal },
  ];
  const isActiveItem = (id: NavTab) => currentTab === id || (id === 'more' && MORE_TABS.includes(currentTab));

  return (
    <>
      {/* Desktop & Mobile Top Bar Contract */}
      <header className="sticky top-0 z-30 h-14 bg-neutral-950/80 backdrop-blur-md border-b border-neutral-800/80 px-4 sm:px-6 flex items-center justify-between">
        {/* Zone 1: Single text element wordmark */}
        <div className="flex items-center gap-2">
          <span className="font-extrabold text-base tracking-tight text-white flex items-center gap-2">
            <img src="/icon.svg" alt="" className="w-7 h-7 rounded-lg" />
            IronTrack Pro
          </span>
          <span className="text-[11px] font-mono text-neutral-500 hidden sm:inline">
            · 100% Gratis
          </span>
        </div>

        {/* Zone 2: Desktop clean text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-neutral-400">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`transition-colors hover:text-white ${
                isActiveItem(item.id) ? 'text-amber-400' : ''
              }`}
            >
              {item.label}
              {(badges[item.id] || 0) > 0 && (
                <span className="ml-1 inline-block min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold leading-4 text-center">
                  {badges[item.id]}
                </span>
              )}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1-2 primary actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenBackupModal}
            className="p-2 text-neutral-400 hover:text-white rounded-xl hover:bg-neutral-900 transition text-xs flex items-center gap-1.5"
            title="Copia de seguridad y exportar"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">Backup</span>
          </button>

          {!activeWorkout && (
            <button
              onClick={onStartEmptyWorkout}
              className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 active:scale-95 text-neutral-950 font-bold text-xs rounded-xl shadow-md shadow-amber-400/20 transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <Flame className="w-3.5 h-3.5 fill-current" />
              <span>Entrenar</span>
            </button>
          )}
        </div>
      </header>

      {/* Floating Active Workout Mini-Bar (if a workout is underway) */}
      {activeWorkout && (
        <div
          className="fixed md:bottom-4 left-3 right-3 sm:left-auto sm:right-6 sm:w-96 z-40 animate-in slide-in-from-bottom-3 duration-200"
          style={{ bottom: window.innerWidth < 768 ? 'calc(4.5rem + env(safe-area-inset-bottom))' : undefined }}
        >
          <div
            onClick={onOpenActiveWorkout}
            className="p-3 bg-neutral-900/95 border border-amber-500/50 rounded-2xl shadow-2xl backdrop-blur-md flex items-center justify-between cursor-pointer hover:bg-neutral-850 active:scale-[0.99] transition group"
          >
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-xl bg-amber-400 text-neutral-950 flex items-center justify-center font-bold shrink-0">
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </div>
              <div className="truncate">
                <span className="text-xs font-bold text-white group-hover:text-amber-400 transition-colors block truncate">
                  {activeWorkout.title || 'Entrenamiento en Vivo'}
                </span>
                <span className="text-[11px] font-mono text-amber-400 font-semibold flex items-center gap-1">
                  <Timer className="w-3 h-3" />
                  {formatElapsed(elapsed)} · {activeWorkout.exercises.length} ejercicios
                </span>
              </div>
            </div>

            <button className="px-3 py-1 bg-amber-400 text-neutral-950 font-bold text-xs rounded-xl shadow shrink-0">
              Ver
            </button>
          </div>
        </div>
      )}

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-neutral-950/95 backdrop-blur-md border-t border-neutral-800/80 px-1 flex items-start justify-around"
        style={{ height: 'calc(4rem + env(safe-area-inset-bottom))', paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = isActiveItem(item.id);
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`flex-1 min-w-0 h-16 flex flex-col items-center justify-center rounded-xl transition-all ${
                isActive ? 'text-amber-400' : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              <span className="relative">
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5]' : 'stroke-[1.8]'}`} />
                {(badges[item.id] || 0) > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold leading-4 text-center">
                    {badges[item.id]}
                  </span>
                )}
              </span>
              <span className="text-[10px] sm:text-[11px] font-semibold tracking-tight mt-1 truncate max-w-full px-0.5">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
