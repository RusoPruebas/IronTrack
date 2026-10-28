import React, { useState } from 'react';
import { BookOpen, Layers, Bell, LayoutGrid, Download, ChevronRight, Smartphone, X, Share, PlusSquare, Cloud } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { APP_VERSION_NAME } from '../../version';

interface MoreViewProps {
  onOpenExercises: () => void;
  onOpenTools: () => void;
  onOpenNotifications: () => void;
  onOpenWidget: () => void;
  onOpenBackup: () => void;
  onOpenAccount: () => void;
}

const Item: React.FC<{
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
}> = ({ icon, title, subtitle, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full flex items-center gap-3 p-3.5 bg-neutral-900 border border-neutral-800 rounded-2xl text-left active:scale-[0.99] hover:border-neutral-700 transition"
  >
    <span className="w-10 h-10 shrink-0 rounded-xl bg-amber-400/10 text-amber-400 flex items-center justify-center">
      {icon}
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-bold text-white">{title}</span>
      <span className="block text-[11px] text-neutral-400 truncate">{subtitle}</span>
    </span>
    <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
  </button>
);

const InstallGuide: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const shareUrl = typeof window !== 'undefined' && !Capacitor.isNativePlatform() ? window.location.origin : null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-neutral-900 border border-neutral-800 rounded-t-3xl sm:rounded-3xl p-5 space-y-4"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-amber-400" />
            Instalar IronTrack
          </h3>
          <button onClick={onClose} className="w-8 h-8 rounded-xl bg-neutral-800 text-neutral-400 flex items-center justify-center" aria-label="Cerrar">
            <X className="w-4 h-4" />
          </button>
        </div>

        {shareUrl && (
          <p className="text-xs text-neutral-400">
            Dirección de la app: <span className="font-mono text-amber-300 break-all">{shareUrl}</span>
          </p>
        )}

        <div className="p-3.5 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-2">
          <p className="text-sm font-bold text-white">iPhone</p>
          <ol className="list-decimal pl-5 space-y-1.5 text-xs text-neutral-300">
            <li>Abre la dirección de la app en <strong>Safari</strong> (en otros navegadores no se puede).</li>
            <li>
              Toca <Share className="w-3.5 h-3.5 inline -mt-0.5" /> <strong>Compartir</strong> (abajo en el centro).
            </li>
            <li>
              Elige <PlusSquare className="w-3.5 h-3.5 inline -mt-0.5" /> <strong>Añadir a pantalla de inicio</strong> y
              luego <strong>Añadir</strong>.
            </li>
          </ol>
          <p className="text-[11px] text-neutral-500">
            En iPhone no hay widget ni recordatorio diario, y los datos se guardan solo en ese móvil: haz copias de
            seguridad de vez en cuando.
          </p>
        </div>

        <div className="p-3.5 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-2">
          <p className="text-sm font-bold text-white">Android</p>
          <p className="text-xs text-neutral-300">
            Lo mejor es el APK, que tiene widget y notificaciones. Si prefieres la versión web: abre la dirección en{' '}
            <strong>Chrome</strong>, toca <strong>⋮</strong> y elige <strong>Instalar aplicación</strong>.
          </p>
        </div>
      </div>
    </div>
  );
};

export const MoreView: React.FC<MoreViewProps> = ({
  onOpenExercises,
  onOpenTools,
  onOpenNotifications,
  onOpenWidget,
  onOpenBackup,
  onOpenAccount,
}) => {
  const [showInstall, setShowInstall] = useState(false);
  return (
  <div className="space-y-5 pb-24 animate-in fade-in duration-200">
    <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">Más</h1>

    <div className="space-y-2">
      <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 px-1">Gimnasio</p>
      <Item
        icon={<BookOpen className="w-5 h-5" />}
        title="Ejercicios"
        subtitle="Catálogo, vídeos de técnica y tus ejercicios propios"
        onClick={onOpenExercises}
      />
      <Item
        icon={<Layers className="w-5 h-5" />}
        title="Herramientas"
        subtitle="Calculadora de discos, 1RM y cronómetro"
        onClick={onOpenTools}
      />
    </div>

    <div className="space-y-2">
      <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 px-1">Ajustes</p>
      <Item
        icon={<Bell className="w-5 h-5" />}
        title="Notificaciones"
        subtitle="Recordatorio diario y hora del aviso"
        onClick={onOpenNotifications}
      />
      <Item
        icon={<LayoutGrid className="w-5 h-5" />}
        title="Widget"
        subtitle="Vista previa del widget para la pantalla de inicio"
        onClick={onOpenWidget}
      />
      <Item
        icon={<Cloud className="w-5 h-5" />}
        title="Cuenta y copia en la nube"
        subtitle="Tu usuario, copia automática y recuperar en otro móvil"
        onClick={onOpenAccount}
      />
      <Item
        icon={<Download className="w-5 h-5" />}
        title="Copia de seguridad"
        subtitle="Exportar o importar un archivo con tus datos"
        onClick={onOpenBackup}
      />
      <Item
        icon={<Smartphone className="w-5 h-5" />}
        title="Instalar en iPhone o Android"
        subtitle="Cómo tener la app en la pantalla de inicio"
        onClick={() => setShowInstall(true)}
      />
      <p className="pt-2 text-center text-[11px] text-neutral-600">IronTrack Pro · versión {APP_VERSION_NAME}</p>
    </div>

    {showInstall && <InstallGuide onClose={() => setShowInstall(false)} />}
  </div>
  );
};
