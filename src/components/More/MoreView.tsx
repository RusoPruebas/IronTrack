import React, { useState } from 'react';
import { BookOpen, Layers, Bell, LayoutGrid, Download, Smartphone, Share, PlusSquare, Cloud, ChevronRight, Sparkles, SlidersHorizontal, Gift, MapPin, Scale } from 'lucide-react';
import { ReviewExportModal } from './ReviewExportModal';
import { IncrementsSheet } from './IncrementsSheet';
import { GymSheet } from '../Gyms/GymSheet';
import { BodyLogModal } from '../Body/BodyLogModal';
import { WrappedModal } from '../Wrapped/WrappedModal';
import { availableWrapped, MONTHS, WrappedPeriod } from '../../utils/wrapped';
import { MascotArt } from '../Mascot/Mascot';
import { getMascot } from '../../utils/mascot';
import { storage } from '../../utils/storage';
import { ListGroup, MenuRow, Sheet } from '../ui/Sheet';
import { useMe } from '../Friends/friendsStore';
import { Avatar, OverallChip } from '../Friends/shared';
import { buildPublicStats, timeAgo } from '../../utils/friendsApi';
import { Capacitor } from '@capacitor/core';
import { APP_VERSION_NAME } from '../../version';

const WrappedList: React.FC<{ open: boolean; onClose: () => void; onPick: (p: WrappedPeriod) => void }> = ({ open, onClose, onPick }) => {
  const list = open ? availableWrapped(storage.getWorkoutHistory()) : [];
  const now = new Date();
  return (
    <Sheet open={open} onClose={onClose} title="Tus resúmenes" subtitle="Cada mes (y cada año) en historias para ver y compartir">
      {list.length === 0 ? (
        <p className="text-sm text-neutral-400">Cuando termines tu primer entreno aparecerá aquí el resumen del mes.</p>
      ) : (
        <div className="bg-neutral-800/50 rounded-2xl divide-y divide-neutral-800 overflow-hidden">
          {list.map((p) => {
            const current = p.kind === 'month' && p.year === now.getFullYear() && p.month === now.getMonth();
            const label = p.kind === 'year' ? `Tu ${p.year}` : `${MONTHS[p.month!].charAt(0).toUpperCase()}${MONTHS[p.month!].slice(1)} ${p.year}`;
            return (
              <button
                key={p.kind + p.year + (p.month ?? '')}
                onClick={() => onPick(p)}
                className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-neutral-800"
              >
                <span className={`flex-1 text-[15px] ${p.kind === 'year' ? 'font-extrabold text-amber-400' : 'font-semibold text-white'}`}>{label}</span>
                {current && <span className="text-xs text-neutral-500">en curso</span>}
                <ChevronRight className="w-4 h-4 text-neutral-500" />
              </button>
            );
          })}
        </div>
      )}
    </Sheet>
  );
};

interface MoreViewProps {
  onOpenExercises: () => void;
  onOpenTools: () => void;
  onOpenNotifications: () => void;
  onOpenWidget: () => void;
  onOpenBackup: () => void;
  onOpenAccount: () => void;
}

const InstallGuide: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const shareUrl = typeof window !== 'undefined' && !Capacitor.isNativePlatform() ? window.location.origin : null;
  return (
    <Sheet open={open} onClose={onClose} title="Instalar IronTrack" subtitle={shareUrl ? `Dirección: ${shareUrl}` : undefined}>
      <div className="space-y-3">
        <div className="p-4 bg-neutral-800/60 rounded-2xl space-y-2">
          <p className="text-[15px] font-semibold text-white">iPhone</p>
          <ol className="list-decimal pl-5 space-y-1.5 text-sm text-neutral-300">
            <li>Abre la dirección de la app en <strong>Safari</strong>.</li>
            <li>
              Toca <Share className="w-4 h-4 inline -mt-0.5" /> <strong>Compartir</strong>.
            </li>
            <li>
              Elige <PlusSquare className="w-4 h-4 inline -mt-0.5" /> <strong>Añadir a pantalla de inicio</strong>.
            </li>
          </ol>
          <p className="text-xs text-neutral-500">En iPhone no hay widget ni recordatorio diario.</p>
        </div>
        <div className="p-4 bg-neutral-800/60 rounded-2xl space-y-1.5">
          <p className="text-[15px] font-semibold text-white">Android</p>
          <p className="text-sm text-neutral-300">
            Lo mejor es el APK (widget y notificaciones). Versión web: en <strong>Chrome</strong>, toca <strong>⋮</strong> →{' '}
            <strong>Instalar aplicación</strong>.
          </p>
        </div>
      </div>
    </Sheet>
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
  const [showReview, setShowReview] = useState(false);
  const [showInc, setShowInc] = useState(false);
  const [showGyms, setShowGyms] = useState(false);
  const [showBody, setShowBody] = useState(false);
  const [gymLabel, setGymLabel] = useState(() => storage.getCurrentGym()?.name || 'Uno solo');
  const [showWrappedList, setShowWrappedList] = useState(false);
  const [wrapped, setWrapped] = useState<WrappedPeriod | null>(null);
  const me = useMe();
  const stats = React.useMemo(() => buildPublicStats().summary, []);
  const mascot = React.useMemo(() => getMascot(storage.getWorkoutHistory()), []);
  const ic = (el: React.ReactNode) => <span className="w-8 h-8 rounded-[9px] bg-neutral-800 text-neutral-200 flex items-center justify-center">{el}</span>;
  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <h1 className="screen-title pt-1">Más</h1>

      {me && (
        <button onClick={onOpenAccount} className="w-full flex items-center gap-3.5 p-4 bg-neutral-900 rounded-2xl text-left active:bg-neutral-800/70">
          <Avatar user={me} size="lg" />
          <span className="flex-1 min-w-0">
            <span className="block text-[17px] font-semibold text-white truncate">{me.display_name}</span>
            <span className="block text-[13px] text-neutral-500 truncate">
              @{me.username} · <OverallChip user={{ summary: stats }} />
            </span>
            <span className="block text-xs text-neutral-500 mt-0.5">
              {me.backup_updated_at ? `Sincronizado ${timeAgo(me.backup_updated_at)}` : 'Sin sincronizar'}
            </span>
          </span>
          <MascotArt stage={mascot.stage} mood={mascot.mood} size={48} label={`Tu mancuerna: ${mascot.name}`} />
          <ChevronRight className="w-[18px] h-[18px] text-neutral-500 shrink-0" />
        </button>
      )}

      <section className="space-y-2">
        <h2 className="section-label px-1">Gimnasio</h2>
        <ListGroup>
          <MenuRow icon={ic(<BookOpen className="w-[18px] h-[18px]" />)} label="Ejercicios" value="Catálogo y vídeos" chevron onClick={onOpenExercises} />
          <MenuRow icon={ic(<Layers className="w-[18px] h-[18px]" />)} label="Herramientas" value="Discos, 1RM" chevron onClick={onOpenTools} />
          <MenuRow icon={ic(<Sparkles className="w-[18px] h-[18px]" />)} label="Compartir para revisar" value="IA o entrenador" chevron onClick={() => setShowReview(true)} />
          <MenuRow icon={ic(<MapPin className="w-[18px] h-[18px]" />)} label="Gimnasios" value={gymLabel} chevron onClick={() => setShowGyms(true)} />
          <MenuRow icon={ic(<Scale className="w-[18px] h-[18px]" />)} label="Peso y medidas" value="Tu evolución" chevron onClick={() => setShowBody(true)} />
          <MenuRow icon={ic(<Gift className="w-[18px] h-[18px]" />)} label="Tus resúmenes" value="Mes y año" chevron onClick={() => setShowWrappedList(true)} />
          <MenuRow icon={ic(<SlidersHorizontal className="w-[18px] h-[18px]" />)} label="Saltos de peso" value="De tu gimnasio" chevron onClick={() => setShowInc(true)} />
        </ListGroup>
      </section>

      <section className="space-y-2">
        <h2 className="section-label px-1">Ajustes</h2>
        <ListGroup>
          <MenuRow icon={ic(<Bell className="w-[18px] h-[18px]" />)} label="Notificaciones" chevron onClick={onOpenNotifications} />
          <MenuRow icon={ic(<LayoutGrid className="w-[18px] h-[18px]" />)} label="Widget" chevron onClick={onOpenWidget} />
          <MenuRow icon={ic(<Cloud className="w-[18px] h-[18px]" />)} label="Cuenta y sincronización" chevron onClick={onOpenAccount} />
          <MenuRow icon={ic(<Download className="w-[18px] h-[18px]" />)} label="Exportar o importar datos" chevron onClick={onOpenBackup} />
          <MenuRow icon={ic(<Smartphone className="w-[18px] h-[18px]" />)} label="Instalar en el móvil" chevron onClick={() => setShowInstall(true)} />
        </ListGroup>
      </section>

      <p className="text-center text-xs text-neutral-600">IronTrack · versión {APP_VERSION_NAME}</p>

      <InstallGuide open={showInstall} onClose={() => setShowInstall(false)} />
      <IncrementsSheet open={showInc} onClose={() => setShowInc(false)} />
      <GymSheet open={showGyms} onClose={() => setShowGyms(false)} onChanged={() => setGymLabel(storage.getCurrentGym()?.name || 'Uno solo')} />
      {showBody && <BodyLogModal onClose={() => setShowBody(false)} />}
      <WrappedList
        open={showWrappedList}
        onClose={() => setShowWrappedList(false)}
        onPick={(p) => {
          setShowWrappedList(false);
          setWrapped(p);
        }}
      />
      {wrapped && <WrappedModal period={wrapped} onClose={() => setWrapped(null)} />}
      {showReview && <ReviewExportModal onClose={() => setShowReview(false)} />}
    </div>
  );
};
