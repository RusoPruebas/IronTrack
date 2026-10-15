import React, { useState, useEffect } from 'react';
import { Bell, Flame, Check, AlertCircle, X, Volume2, Sparkles, Send } from 'lucide-react';
import { storage } from '../../utils/storage';
import { notificationService, NOTIFICATION_PHRASES } from '../../utils/notificationService';

interface NotificationSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationSettingsModal: React.FC<NotificationSettingsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [settings, setSettings] = useState(() => storage.getSettings());
  const [permStatus, setPermStatus] = useState<'granted' | 'denied' | 'prompt'>('prompt');
  const [testResult, setTestResult] = useState<string | null>(null);
  const [isSendingTest, setIsSendingTest] = useState(false);

  useEffect(() => {
    if (isOpen) {
      notificationService.checkPermission().then(setPermStatus);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleToggleEnabled = async (enabled: boolean) => {
    const updated = { ...settings, notificationsEnabled: enabled };
    setSettings(updated);
    storage.saveSettings(updated);

    if (enabled) {
      const granted = await notificationService.requestPermission();
      setPermStatus(granted ? 'granted' : 'denied');
      if (granted) {
        await notificationService.scheduleDailyReminder();
      }
    } else {
      await notificationService.cancelAll();
    }
  };

  const handleTimeChange = async (time: string) => {
    const updated = { ...settings, notificationTime: time };
    setSettings(updated);
    storage.saveSettings(updated);
    if (updated.notificationsEnabled) {
      await notificationService.scheduleDailyReminder();
    }
  };

  const handleSendTest = async () => {
    setIsSendingTest(true);
    setTestResult(null);
    try {
      const res = await notificationService.sendTestNotification();
      setTestResult(res.message);
      const perm = await notificationService.checkPermission();
      setPermStatus(perm);
    } catch (e: any) {
      setTestResult('Error: ' + (e?.message || 'No se pudo enviar'));
    } finally {
      setIsSendingTest(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-neutral-900 border border-neutral-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/10 border border-amber-400/30 text-amber-400 flex items-center justify-center">
              <Bell className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Notificaciones y Motivación
              </h2>
              <p className="text-xs text-neutral-400">
                Avisos locales para no fallar a tu entrenamiento del día
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white flex items-center justify-center transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main Switch */}
        <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl flex items-center justify-between">
          <div className="space-y-0.5 pr-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <span>Recordatorio si no has entrenado</span>
              <span className="text-[10px] bg-amber-400/10 text-amber-400 border border-amber-400/20 px-2 py-0.5 rounded-full font-mono">
                100% Offline
              </span>
            </h3>
            <p className="text-xs text-neutral-400">
              Si no has registrado sesión al llegar la hora, tu móvil te lanzará una alerta motivacional.
            </p>
          </div>

          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={settings.notificationsEnabled}
              onChange={(e) => handleToggleEnabled(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-neutral-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-400"></div>
          </label>
        </div>

        {/* Hora y frases */}
        {settings.notificationsEnabled && (
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* Hour Picker */}
            <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-white">Hora del Recordatorio Diario</h4>
                <p className="text-[11px] text-neutral-400">
                  Hora recomendada: entre 18:00 y 20:00 de la tarde
                </p>
              </div>

              <input
                type="time"
                value={settings.notificationTime || '19:00'}
                onChange={(e) => handleTimeChange(e.target.value)}
                className="bg-neutral-900 border border-neutral-700 text-white font-mono text-sm px-3 py-1.5 rounded-xl outline-none focus:border-amber-400 cursor-pointer"
              />
            </div>

            {/* Batería de frases */}
            <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-1.5">
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-400 fill-current" />
                {NOTIFICATION_PHRASES.length} frases al azar
              </h4>
              <p className="text-[11px] text-neutral-400 leading-relaxed">
                Cada día te llega una distinta y no se repite ninguna hasta que hayan salido todas.
                Si ese día ya has entrenado, no te llega.
              </p>
            </div>

            {/* Test Button */}
            <div className="p-4 bg-gradient-to-r from-amber-500/10 to-transparent border border-amber-500/20 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-white">Probar Notificación en Vivo</h4>
                  <p className="text-[11px] text-neutral-400">
                    Lanza una alerta instantánea para comprobar sonido y formato.
                  </p>
                </div>
                <button
                  onClick={handleSendTest}
                  disabled={isSendingTest}
                  className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded-xl shadow-md transition flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSendingTest ? 'Enviando...' : 'Probar Ahora'}</span>
                </button>
              </div>

              {testResult && (
                <div className="p-2.5 rounded-xl bg-neutral-900 border border-amber-500/30 text-xs font-medium text-amber-300 flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>{testResult}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer info */}
        <div className="text-[11px] text-neutral-500 text-center pt-1">
          Funciona tanto en la app web PWA como en el APK nativo de Android mediante alarmas locales.
        </div>
      </div>
    </div>
  );
};
