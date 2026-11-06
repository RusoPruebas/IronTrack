import React, { useMemo } from 'react';
import { ChevronLeft, LayoutGrid, Calendar, Timer, Trophy, Play } from 'lucide-react';
import { RoutineTemplate, MuscleGroup } from '../../types/gym';
import { storage } from '../../utils/storage';
import { widgetBridge } from '../../utils/widgetBridge';
import { getMascot } from '../../utils/mascot';
import { muscleLoad, MUSCLE_LABELS } from '../../utils/stats';
import { MascotArt } from '../Mascot/Mascot';
import { bodyViewSvg, levelForSets } from '../MuscleMap/bodyMapData';

interface WidgetHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStartRoutine?: (routine: RoutineTemplate) => void;
}

/** Pantalla "Widget": qué widgets hay y cómo ponerlos */
export const WidgetHubModal: React.FC<WidgetHubModalProps> = ({ isOpen, onClose }) => {
  const history = useMemo(() => storage.getWorkoutHistory(), []);
  const mascot = useMemo(() => getMascot(history), [history]);
  const body = useMemo(() => {
    const load = muscleLoad(history, 'week');
    const lv: Partial<Record<MuscleGroup, number>> = {};
    (Object.keys(MUSCLE_LABELS) as MuscleGroup[]).forEach((k) => (lv[k] = levelForSets(load.sets[k] || 0)));
    return bodyViewSvg('front', lv, { width: 22, height: 47 }) + bodyViewSvg('back', lv, { width: 22, height: 47 });
  }, [history]);

  if (!isOpen) return null;

  const items: { icon: React.ReactNode; title: string; size: string; text: string }[] = [
    {
      icon: <Play className="w-5 h-5" />,
      title: 'Hoy toca',
      size: 'Grande',
      text: 'La rutina que te toca con sus ejercicios y pesos, los días de la semana y el botón Empezar.',
    },
    {
      icon: <MascotArt stage={mascot.stage} mood={mascot.mood} size={40} />,
      title: 'Racha',
      size: 'Cuadrado',
      text: 'Tu mancuerna y las semanas seguidas. Se preocupa si a mitad de semana aún no has entrenado.',
    },
    {
      icon: <span className="flex" dangerouslySetInnerHTML={{ __html: body }} />,
      title: 'Músculos de la semana',
      size: 'Cuadrado',
      text: 'El cuerpo con lo que has trabajado esta semana y lo que te falta. Se pone a cero cada lunes.',
    },
    { icon: <Calendar className="w-5 h-5" />, title: 'Calendario del mes', size: 'Cuadrado', text: 'Los días que has entrenado este mes.' },
    {
      icon: <Timer className="w-5 h-5" />,
      title: 'Descanso',
      size: 'Alargado',
      text: 'Con un entreno en curso: la cuenta atrás del descanso y la siguiente serie, sin abrir la app.',
    },
    { icon: <Trophy className="w-5 h-5" />, title: 'Último entreno', size: 'Alargado', text: 'Minutos, volumen y récords de tu última sesión.' },
    { icon: <LayoutGrid className="w-5 h-5" />, title: 'Empezar', size: 'Cuadrado', text: 'Un botón que abre la app directamente entrenando.' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-neutral-950 overflow-y-auto animate-screen">
      <div
        className="max-w-lg mx-auto px-4 space-y-5"
        style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top))', paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
      >
        <button onClick={onClose} className="h-11 -ml-1 flex items-center gap-0.5 text-neutral-400 text-[15px]">
          <ChevronLeft className="w-5 h-5" />
          Más
        </button>
        <div className="space-y-1.5">
          <h1 className="screen-title">Widgets</h1>
          <p className="text-sm leading-5 text-neutral-400">
            Mantén pulsado un hueco de la pantalla de inicio, toca <b className="text-neutral-200">Widgets</b> y busca{' '}
            <b className="text-neutral-200">IronTrack</b>. Puedes hacerlos más grandes o más pequeños.
          </p>
        </div>

        <div className="bg-neutral-900 rounded-2xl divide-y divide-neutral-800">
          {items.map((it) => (
            <div key={it.title} className="flex items-start gap-3 px-4 py-3.5">
              <span className="w-12 min-h-12 shrink-0 rounded-xl bg-neutral-800 text-amber-400 flex items-center justify-center overflow-hidden">
                {it.icon}
              </span>
              <span className="flex-1 min-w-0">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-[15px] font-semibold text-white">{it.title}</span>
                  <span className="text-[11px] text-neutral-500 shrink-0">{it.size}</span>
                </span>
                <span className="block text-[13px] leading-5 text-neutral-400">{it.text}</span>
              </span>
            </div>
          ))}
        </div>

        <button
          onClick={() => widgetBridge.syncWidgetData()}
          className="w-full h-12 rounded-[14px] bg-neutral-800 text-white text-[15px] font-semibold"
        >
          Actualizar widgets ahora
        </button>
        <p className="text-xs leading-[18px] text-neutral-500">
          Se actualizan solos al entrenar, al salir de la app y cada media hora. Solo en el APK de Android: en iPhone (versión web)
          Apple no permite widgets.
        </p>
      </div>
    </div>
  );
};
