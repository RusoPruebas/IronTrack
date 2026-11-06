/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Navigation, NavTab } from './components/Navigation';
import { MoreView } from './components/More/MoreView';
import { NotificationSettingsModal } from './components/Notifications/NotificationSettingsModal';
import { WidgetHubModal } from './components/Widgets/WidgetHubModal';
import { ChevronLeft } from 'lucide-react';
import { RoutineListView } from './components/Routines/RoutineListView';
import { WorkoutHistoryView } from './components/History/WorkoutHistoryView';
import { ExerciseListView } from './components/Exercises/ExerciseListView';
import { ToolsView } from './components/Tools/ToolsView';
import { AnalyticsView } from './components/Analytics/AnalyticsView';
import { FriendsView } from './components/Friends/FriendsView';
import { AccountModal } from './components/Friends/AccountModal';
import { refreshOverview, unseenInbox, useOverview } from './components/Friends/friendsStore';
import { Avatar } from './components/Friends/shared';
import { AuthPanel } from './components/Friends/AuthPanel';
import { UpdateBanner } from './components/UpdateBanner';
import { friendsApi } from './utils/friendsApi';
import { exerciseVideos } from './utils/exerciseVideos';
import { ActiveWorkoutModal } from './components/LiveWorkout/ActiveWorkoutModal';
import { BackupModal } from './components/Settings/BackupModal';
import { ActiveWorkout, CompletedWorkout } from './types/gym';
import { storage } from './utils/storage';
import { widgetBridge, listenWidgetActions } from './utils/widgetBridge';
import { buildFromRoutineItem } from './utils/workoutBuilder';
import { notificationService } from './utils/notificationService';

export default function App() {
  const [currentTab, setCurrentTab] = useState<NavTab>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('duel')) return 'friends';
    }
    return 'routines';
  });
  const [activeWorkout, setActiveWorkout] = useState<ActiveWorkout | null>(() =>
    storage.getActiveWorkout()
  );
  const [isActiveModalOpen, setIsActiveModalOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isWidgetOpen, setIsWidgetOpen] = useState(false);
  const [dataRevision, setDataRevision] = useState(0);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [dismissedInvites, setDismissedInvites] = useState<string[]>([]);
  const [startInDuel] = useState(() =>
    typeof window !== 'undefined' && !!new URLSearchParams(window.location.search).get('duel')
  );
  const overview = useOverview();
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  // La cuenta es obligatoria: sin sesión se muestra el registro / inicio de sesión
  const [showWelcome, setShowWelcome] = useState(() => !friendsApi.isLoggedIn());
  useEffect(() => friendsApi.subscribe((me) => setShowWelcome(!me)), []);

  // Amigos: sincronizar al abrir y consultar solicitudes/retos cada minuto con la app abierta
  useEffect(() => {
    friendsApi.backgroundSync().then(() => refreshOverview().catch(() => {}));
    exerciseVideos.refreshShared();
    let lastSync = Date.now();
    const poll = () => {
      if (document.visibilityState !== 'visible' || !friendsApi.isLoggedIn()) return;
      refreshOverview().catch(() => {});
    };
    const timer = setInterval(poll, 60000);
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      poll();
      // Al volver a la app: sincronizar (otro móvil puede haber guardado algo)
      if (Date.now() - lastSync > 2 * 60000) {
        lastSync = Date.now();
        friendsApi.backgroundSync();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const friendsBadge = (overview?.incoming.length || 0) + (overview?.invites.length || 0) + unseenInbox(overview);
  const pendingInvite = overview?.invites.find((i) => !dismissedInvites.includes(i.id));

  // Background silent initialization: sync widget payload & schedule unexpected motivational alerts
  useEffect(() => {
    widgetBridge.syncWidgetData();
    const settings = storage.getSettings();
    if (settings.notificationsEnabled) {
      notificationService.scheduleDailyReminder().catch(() => {});
    }
  }, []);

  // Al salir de la app (pantalla de inicio), actualizar el widget con lo último
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') widgetBridge.syncWidgetData();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  // Sync active workout from storage
  useEffect(() => {
    const active = storage.getActiveWorkout();
    setActiveWorkout(active);
  }, [dataRevision]);

  const handleStartWorkout = (workout: ActiveWorkout) => {
    setActiveWorkout(workout);
    setIsActiveModalOpen(true);
    widgetBridge.syncWidgetData();
  };

  // Botón "Empezar" de los widgets: abre el entreno en curso o empieza la rutina de hoy
  useEffect(() => {
    return listenWidgetActions((action) => {
      if (action !== 'start_today') return;
      const current = storage.getActiveWorkout();
      if (current) {
        setActiveWorkout(current);
        setIsActiveModalOpen(true);
        return;
      }
      const routines = storage.getRoutines();
      if (routines.length === 0) {
        handleStartEmptyWorkout();
        return;
      }
      const dayIdx = (new Date().getDay() + 6) % 7; // lunes = 0 (igual que el widget)
      const routine = routines[dayIdx % routines.length];
      const all = storage.getExercises();
      const workout: ActiveWorkout = {
        id: `workout_${Date.now()}`,
        title: routine.title,
        startTime: Date.now(),
        routineSourceId: routine.id,
        exercises: routine.exercises.map((re) =>
          buildFromRoutineItem(
            re,
            all.find((e) => e.id === re.exerciseId) || {
              id: re.exerciseId,
              name: 'Ejercicio',
              category: 'pecho',
              equipment: 'barra',
            }
          )
        ),
      };
      storage.saveActiveWorkout(workout);
      handleStartWorkout(workout);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartEmptyWorkout = () => {
    const empty: ActiveWorkout = {
      id: `workout_${Date.now()}`,
      title: 'Entrenamiento Libre',
      startTime: Date.now(),
      exercises: [],
    };
    storage.saveActiveWorkout(empty);
    setActiveWorkout(empty);
    setIsActiveModalOpen(true);
    widgetBridge.syncWidgetData();
  };

  const handleWorkoutCompleted = (_completed: CompletedWorkout) => {
    setActiveWorkout(null);
    widgetBridge.syncWidgetData();
    friendsApi.backgroundSync();
    setDataRevision((r) => r + 1);
  };

  const handleDataChanged = () => {
    setDataRevision((r) => r + 1);
    setActiveWorkout(storage.getActiveWorkout());
    widgetBridge.syncWidgetData();
  };

  // Si llegan datos de otro móvil, refrescar las pantallas
  useEffect(() => friendsApi.onRemoteChange(() => handleDataChanged()), []); // eslint-disable-line react-hooks/exhaustive-deps

  if (showWelcome) {
    return (
      <div className="min-h-screen bg-neutral-950 text-neutral-100 font-sans">
        <div
          className="max-w-md mx-auto px-4"
          style={{ paddingTop: 'calc(1rem + env(safe-area-inset-top))', paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}
        >
          <AuthPanel
            welcome
            onLoggedIn={(_me, { restored }) => {
              setShowWelcome(false);
              if (restored) handleDataChanged();
              friendsApi.backgroundSync().then(() => refreshOverview().catch(() => {}));
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col font-sans selection:bg-amber-400 selection:text-neutral-950">
      {/* Top Header & Navigation */}
      <Navigation
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        activeWorkout={activeWorkout}
        onOpenActiveWorkout={() => setIsActiveModalOpen(true)}
        onOpenBackupModal={() => setIsBackupModalOpen(true)}
        onStartEmptyWorkout={handleStartEmptyWorkout}
        badges={{ friends: friendsBadge }}
      />

      <UpdateBanner />

      {/* Aviso de reto cuando no estás en Amigos */}
      {pendingInvite && currentTab !== 'friends' && (
        <div className="sticky top-0 md:top-14 z-20 px-3" style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top))' }}>
          <div className="animate-sheet max-w-5xl mx-auto px-3.5 py-3 bg-amber-950 border border-amber-800 rounded-2xl shadow-xl flex items-center gap-3">
            <Avatar user={pendingInvite.from} />
            <p className="text-sm text-white min-w-0 flex-1">
              <b className="font-semibold">{pendingInvite.from.display_name}</b> te reta a un duelo
            </p>
            <button
              onClick={() => setCurrentTab('friends')}
              className="h-9 px-3.5 rounded-[10px] bg-amber-400 text-neutral-950 text-[13px] font-bold shrink-0"
            >
              Ver
            </button>
            <button
              onClick={() => setDismissedInvites((d) => [...d, pendingInvite.id])}
              className="w-8 h-9 text-neutral-400 shrink-0 flex items-center justify-center"
              aria-label="Cerrar aviso"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
        </div>
      )}

      {!online && (
        <div className="sticky top-0 md:top-14 z-20 px-3" style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top))' }}>
          <div className="max-w-5xl mx-auto h-9 px-3 rounded-xl bg-neutral-800 text-neutral-300 text-xs flex items-center justify-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-neutral-500" />
            Sin conexión · tus entrenos se guardan y se sincronizarán luego
          </div>
        </div>
      )}

      {/* Main Page Container */}
      <main
        key={currentTab}
        className="animate-screen flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 md:pt-6 md:pb-10"
        style={{
          paddingTop: 'max(calc(env(safe-area-inset-top) + 1rem), 1rem)',
          paddingBottom: `calc(${activeWorkout ? '10rem' : '6rem'} + env(safe-area-inset-bottom))`,
        }}
      >
        {currentTab === 'routines' && (
          <RoutineListView
            key={`routines_${dataRevision}`}
            onStartWorkout={handleStartWorkout}
          />
        )}

        {currentTab === 'history' && (
          <WorkoutHistoryView key={`history_${dataRevision}`} onStartWorkout={handleStartWorkout} />
        )}

        {(currentTab === 'exercises' || currentTab === 'tools') && (
          <button
            type="button"
            onClick={() => setCurrentTab('more')}
            className="h-11 -ml-1 mb-1 inline-flex items-center gap-0.5 text-[15px] text-neutral-400"
          >
            <ChevronLeft className="w-5 h-5" />
            Más
          </button>
        )}

        {currentTab === 'exercises' && (
          <ExerciseListView key={`exercises_${dataRevision}`} />
        )}

        {currentTab === 'more' && (
          <MoreView
            onOpenExercises={() => setCurrentTab('exercises')}
            onOpenTools={() => setCurrentTab('tools')}
            onOpenNotifications={() => setIsNotificationsOpen(true)}
            onOpenWidget={() => setIsWidgetOpen(true)}
            onOpenBackup={() => setIsBackupModalOpen(true)}
            onOpenAccount={() => setIsAccountOpen(true)}
          />
        )}

        {currentTab === 'friends' && (
          <FriendsView
            startInDuel={startInDuel}
            onOpenAccount={() => setIsAccountOpen(true)}
            onDataChanged={handleDataChanged}
          />
        )}


        {currentTab === 'tools' && <ToolsView />}

        {currentTab === 'analytics' && (
          <AnalyticsView key={`analytics_${dataRevision}`} />
        )}
      </main>

      {/* Active Workout Fullscreen Modal */}
      {isActiveModalOpen && (
        <ActiveWorkoutModal
          isOpen={isActiveModalOpen}
          onClose={() => {
            setIsActiveModalOpen(false);
            setActiveWorkout(storage.getActiveWorkout());
            widgetBridge.syncWidgetData();
          }}
          onWorkoutCompleted={handleWorkoutCompleted}
        />
      )}

      {isNotificationsOpen && (
        <NotificationSettingsModal isOpen={true} onClose={() => setIsNotificationsOpen(false)} />
      )}

      {isAccountOpen && (
        <AccountModal
          onClose={() => setIsAccountOpen(false)}
          onDataChanged={handleDataChanged}
          onGoToFriends={() => {
            setIsAccountOpen(false);
            setCurrentTab('friends');
          }}
        />
      )}

      {isWidgetOpen && <WidgetHubModal isOpen={true} onClose={() => setIsWidgetOpen(false)} />}

      {/* Backup & Settings Modal */}
      {isBackupModalOpen && (
        <BackupModal
          isOpen={isBackupModalOpen}
          onClose={() => setIsBackupModalOpen(false)}
          onDataChanged={handleDataChanged}
        />
      )}
    </div>
  );
}
