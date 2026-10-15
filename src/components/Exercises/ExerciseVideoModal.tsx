import React, { useState } from 'react';
import { X, Play, ExternalLink, Sparkles, AlertTriangle, CheckCircle2, Search, Edit3, Save } from 'lucide-react';
import { Exercise } from '../../types/gym';
import { storage } from '../../utils/storage';

interface ExerciseVideoModalProps {
  exercise: Exercise;
  isOpen: boolean;
  onClose: () => void;
  onExerciseUpdated?: (updated: Exercise) => void;
  /** Si se pasa, muestra un botón para añadir el ejercicio (se usa desde el selector) */
  onAdd?: () => void;
}

export const ExerciseVideoModal: React.FC<ExerciseVideoModalProps> = ({
  exercise,
  isOpen,
  onClose,
  onExerciseUpdated,
  onAdd,
}) => {
  const [isEditingVideo, setIsEditingVideo] = useState(false);
  const [videoInput, setVideoInput] = useState(exercise.videoYoutubeId || exercise.videoUrl || '');

  if (!isOpen) return null;

  // Extract clean YouTube ID
  const getYoutubeEmbedId = (input?: string): string => {
    if (!input) return '';
    // If it's already an 11 char ID
    if (/^[a-zA-Z0-9_-]{11}$/.test(input.trim())) {
      return input.trim();
    }
    // Match youtube.com/watch?v=ID or youtu.be/ID or youtube.com/shorts/ID
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|shorts\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = input.match(regExp);
    return match && match[2].length === 11 ? match[2] : '';
  };

  const defaultYoutubeIds: Record<string, string> = {
    ex_bench_press_barbell: '4Y2ZdHCOXok', // Bench press form guide
    ex_barbell_back_squat: 'bEv6CCg2BC8', // Squat form guide
    ex_deadlift_conventional: 'op9kVnSso6Q', // Deadlift guide
    ex_overhead_press_barbell: '2yjwXTZQDDI', // OHP guide
    ex_barbell_bent_over_row: 'T3N-TO4reRQ', // Barbell row guide
    ex_pullups: 'eGo4IYlbE5g', // Pull-ups guide
    ex_dumbbell_lateral_raise: '3VcKaXpzqRo', // Lateral raise guide
    ex_lat_pulldown_wide: 'CAwf7n6Luuc', // Lat pulldown guide
    ex_dumbbell_incline_press: '8iPEnn-ltC8', // Incline DB press
    ex_romanian_deadlift_barbell: 'JCXUYuzwNrM', // RDL guide
    ex_barbell_biceps_curl: 'kwG2ipFRgfo', // Bicep curl guide
    ex_triceps_pushdown_cable: '2-LAMcpzODU', // Tricep pushdown
    ex_leg_press_45: 'IZxyjW7MPJQ', // Leg press guide
    ex_lying_leg_curl: '1Tq3QdYUuHs', // Leg curl guide
  };

  const currentVideoId =
    getYoutubeEmbedId(exercise.videoYoutubeId) ||
    getYoutubeEmbedId(exercise.videoUrl) ||
    defaultYoutubeIds[exercise.id] ||
    '';

  const handleSaveCustomVideo = () => {
    const extractedId = getYoutubeEmbedId(videoInput);
    const updatedEx: Exercise = {
      ...exercise,
      videoYoutubeId: extractedId || videoInput,
      videoUrl: videoInput,
    };
    storage.saveCustomExercise(updatedEx);
    if (onExerciseUpdated) {
      onExerciseUpdated(updatedEx);
    }
    setIsEditingVideo(false);
  };

  // Cues & mistakes fallback
  const defaultCues: Record<string, { cues: string[]; mistakes: string[] }> = {
    ex_bench_press_barbell: {
      cues: [
        'Retrae y deprime escápulas contra el banco antes de sacar la barra.',
        'Pies firmes clavados en el suelo para generar leg drive.',
        'Trayectoria con arco ligero: desciende al esternón bajo y sube hacia la vertical de los ojos.',
        'Codos en ángulo de 45° a 70° respecto al torso, nunca abiertos a 90°.',
      ],
      mistakes: [
        'Rebotar la barra bruscamente contra el pecho.',
        'Despegar los glúteos del banco en el punto de máxima fuerza.',
        'Doblar las muñecas hacia atrás soportando la barra en los dedos.',
      ],
    },
    ex_barbell_back_squat: {
      cues: [
        'Barra apoyada firme sobre los trapecios con agarre cerrado.',
        'Respira hondo con diafragma y haz bracing abdominal (maniobra de Valsalva).',
        'Inicia el movimiento doblando rodillas y caderas en sincronía.',
        'Rompe el paralelo con las caderas por debajo de las rodillas.',
      ],
      mistakes: [
        'Colapsar las rodillas hacia adentro (valgo) al iniciar la subida.',
        'Despegar los talones del suelo inclinando todo el peso hacia las puntas.',
        'Redondear la zona lumbar (guiño de glúteo excesivo / butt wink).',
      ],
    },
    ex_deadlift_conventional: {
      cues: [
        'Barra a 2-3 cm de las espinillas (mitad del pie).',
        'Agarre justo por fuera de las piernas y brazos como ganchos estirados.',
        'Tensiona los dorsales ("protege tus axilas") antes de despegar la barra.',
        'Empuja el suelo con los talones y extiende cadera al pasar las rodillas.',
      ],
      mistakes: [
        'Tironear con la espalda redondeada sin activar dorsales.',
        'Hiperextender la espalda baja hacia atrás en el bloqueo final.',
        'Alejar la barra del cuerpo durante el ascenso.',
      ],
    },
    ex_overhead_press_barbell: {
      cues: [
        'Codos ligeramente por delante de la barra en la posición inicial.',
        'Aprieta glúteos y abdomen para mantener el torso como una columna sólida.',
        'Mueve la cabeza ligeramente hacia atrás para permitir el paso recto de la barra.',
        'Bloquea arriba con la barra alineada directamente sobre la coronilla.',
      ],
      mistakes: [
        'Arquear excesivamente la espalda baja compensando falta de movilidad.',
        'Empujar la barra en una curva hacia adelante en vez de vertical.',
      ],
    },
  };

  const exerciseCues = exercise.keyCues || defaultCues[exercise.id]?.cues || [
    'Mantén una postura firme con escápulas y abdomen activo.',
    'Controla la fase excéntrica (bajada) en 2-3 segundos.',
    'Realiza un rango de movimiento completo sin recortar recorrido.',
    'Expulsa el aire en el esfuerzo y mantén tensión continua.',
  ];

  const exerciseMistakes = exercise.commonMistakes || defaultCues[exercise.id]?.mistakes || [
    'Usar balanceo o inercia corporal excesiva.',
    'Perder la tensión isométrica en el punto de estiramiento.',
    'Cargar más peso del que permite una técnica estricta.',
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-2xl bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between pb-3 border-b border-neutral-800">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[11px] text-amber-400 font-semibold uppercase tracking-wider">
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Demostración de Técnica en Video</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white tracking-tight flex items-center gap-2">
              {exercise.name}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto py-3.5 space-y-4 pr-1">
          {/* Video Player Container */}
          <div className="relative aspect-video w-full bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden shadow-inner flex items-center justify-center">
            {currentVideoId ? (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${currentVideoId}?rel=0&modestbranding=1&playsinline=1`}
                title={`Técnica de ${exercise.name}`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            ) : (
              <div className="text-center p-6 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-neutral-800/80 flex items-center justify-center mx-auto text-neutral-400">
                  <Play className="w-6 h-6 ml-0.5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Video pendiente de asignar</p>
                  <p className="text-xs text-neutral-400 mt-1 max-w-sm">
                    Puedes enlazar cualquier video o tutorial de YouTube o buscarlo directamente con un clic.
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2 pt-2">
                  <a
                    href={`https://www.youtube.com/results?search_query=tecnica+ejecucion+${encodeURIComponent(
                      exercise.name
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded-xl transition flex items-center gap-1.5"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Buscar Tutorial en YouTube</span>
                    <ExternalLink className="w-3 h-3 ml-0.5" />
                  </a>
                  <button
                    onClick={() => setIsEditingVideo(true)}
                    className="px-3 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-medium rounded-xl transition flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Pegar URL</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Quick link & edit bar */}
          <div className="flex items-center justify-between gap-2 px-1 text-xs">
            <div className="flex items-center gap-2">
              <a
                href={`https://www.youtube.com/results?search_query=tecnica+ejecucion+${encodeURIComponent(
                  exercise.name
                )}`}
                target="_blank"
                rel="noreferrer"
                className="text-neutral-400 hover:text-amber-400 transition flex items-center gap-1 font-medium"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Ver más ángulos y variantes en YouTube</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <button
              onClick={() => setIsEditingVideo(!isEditingVideo)}
              className="text-neutral-400 hover:text-white transition flex items-center gap-1"
              title="Personalizar video"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{isEditingVideo ? 'Cancelar' : 'Cambiar Video'}</span>
            </button>
          </div>

          {/* Edit Video Input Box */}
          {isEditingVideo && (
            <div className="p-3 bg-neutral-950 border border-amber-400/40 rounded-2xl space-y-2 animate-in fade-in duration-150">
              <label className="text-[11px] font-semibold text-neutral-300 block">
                Pega la URL de YouTube o ID del video:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="https://www.youtube.com/watch?v=... o ID de 11 caracteres"
                  value={videoInput}
                  onChange={(e) => setVideoInput(e.target.value)}
                  className="flex-1 bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-1.5 text-xs text-white placeholder-neutral-500 outline-none focus:border-amber-400"
                />
                <button
                  onClick={handleSaveCustomVideo}
                  className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded-xl transition flex items-center gap-1"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Guardar</span>
                </button>
              </div>
            </div>
          )}

          {/* Checklist: Claves de Ejecución y Errores */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {/* Claves de Técnica */}
            <div className="p-3.5 bg-neutral-950/80 border border-emerald-950/60 rounded-2xl space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400 uppercase tracking-wider">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Puntos Clave de Técnica</span>
              </div>
              <ul className="space-y-1.5 text-xs text-neutral-300">
                {exerciseCues.map((cue, idx) => (
                  <li key={idx} className="flex items-start gap-2 leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0 mt-1.5" />
                    <span>{cue}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Errores Comunes */}
            <div className="p-3.5 bg-neutral-950/80 border border-rose-950/60 rounded-2xl space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-rose-400 uppercase tracking-wider">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Errores Comunes a Evitar</span>
              </div>
              <ul className="space-y-1.5 text-xs text-neutral-300">
                {exerciseMistakes.map((err, idx) => (
                  <li key={idx} className="flex items-start gap-2 leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0 mt-1.5" />
                    <span>{err}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-neutral-800 flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-medium rounded-xl transition"
          >
            {onAdd ? 'Volver' : 'Entendido'}
          </button>
          {onAdd && (
            <button
              onClick={onAdd}
              className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded-xl transition active:scale-95"
            >
              Añadir ejercicio
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
