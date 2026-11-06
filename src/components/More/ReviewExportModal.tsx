import React, { useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { ChevronLeft, Copy, Share2, Download, Check, Sparkles } from 'lucide-react';
import { storage } from '../../utils/storage';
import { buildReviewText, loadAbout, ReviewAbout, saveAbout } from '../../utils/reviewExport';
import { saveTextFile } from '../../utils/widgetBridge';
import { Chips, ListGroup } from '../ui/Sheet';
import { haptics } from '../../utils/haptics';

interface Props {
  onClose: () => void;
  /** Abrir ya con una rutina elegida */
  routineId?: string;
}

const GOALS = ['Ganar músculo', 'Ganar fuerza', 'Perder grasa', 'Mantenerme'];
const MINUTES = ['45 min', '60-75 min', '90 min', 'Más de 90 min'];

const inputCls =
  'w-full h-12 bg-neutral-950 border border-neutral-700 focus:border-amber-400 rounded-xl px-3.5 text-[15px] text-white placeholder-neutral-500 outline-none';

/** "Compartir para revisar": resumen en texto para una IA o un entrenador */
export const ReviewExportModal: React.FC<Props> = ({ onClose, routineId }) => {
  const routines = useMemo(() => storage.getRoutines(), []);
  const [about, setAbout] = useState<ReviewAbout>(() => loadAbout());
  const [scope, setScope] = useState<string>(routineId && routines.some((r) => r.id === routineId) ? routineId : 'all');
  const [months, setMonths] = useState<1 | 3 | 6>(3);
  const [forAI, setForAI] = useState(true);
  const [done, setDone] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const text = useMemo(() => buildReviewText({ about, scope, months, forAI }), [about, scope, months, forAI]);
  const patch = (p: Partial<ReviewAbout>) => setAbout((a) => ({ ...a, ...p }));
  const fileName = `irontrack-revision-${new Date().toISOString().slice(0, 10)}.txt`;

  const flash = (msg: string) => {
    saveAbout(about);
    haptics.success();
    setDone(msg);
    window.setTimeout(() => setDone(null), 2500);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    flash('Copiado. Pégalo en ChatGPT, Claude o donde quieras.');
  };

  const share = async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        await saveTextFile(fileName, text, 'share', 'text/plain');
      } else if (navigator.share) {
        await navigator.share({ title: 'Mis entrenos', text });
      } else {
        await copy();
        return;
      }
      flash('Listo para compartir');
    } catch {
      /* el usuario canceló */
    }
  };

  const download = async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        await saveTextFile(fileName, text, 'downloads', 'text/plain');
      } else {
        const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
      flash('Guardado en Descargas');
    } catch {
      setDone('No se ha podido guardar el archivo');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-neutral-950 overflow-y-auto animate-screen">
      <div
        className="max-w-lg mx-auto px-4 space-y-6"
        style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top))', paddingBottom: 'calc(9rem + env(safe-area-inset-bottom))' }}
      >
        <button onClick={onClose} className="h-11 -ml-1 flex items-center gap-0.5 text-neutral-400 text-[15px]">
          <ChevronLeft className="w-5 h-5" />
          Volver
        </button>

        <div className="space-y-1.5">
          <h1 className="screen-title">Compartir para revisar</h1>
          <p className="text-sm leading-5 text-neutral-400">
            Prepara un resumen de tus rutinas y pesos para pasárselo a una IA o a un entrenador y que te dé su opinión.
          </p>
        </div>

        {/* Sobre mí */}
        <section className="space-y-3">
          <h2 className="section-label">Sobre ti</h2>
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-neutral-400">Objetivo principal</p>
            <Chips value={about.goal} onChange={(g) => patch({ goal: g })} options={GOALS.map((g) => ({ id: g, label: g }))} />
          </div>
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-neutral-400">Días que puedes entrenar a la semana</p>
            <div className="grid grid-cols-6 gap-1.5">
              {[2, 3, 4, 5, 6, 7].map((d) => (
                <button
                  key={d}
                  onClick={() => patch({ days: d })}
                  aria-pressed={about.days === d}
                  className={`h-11 rounded-[10px] font-mono text-[17px] font-semibold ${
                    about.days === d ? 'bg-amber-400 text-neutral-950' : 'bg-neutral-900 text-neutral-300'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-neutral-400">Tiempo por sesión</p>
            <Chips value={about.minutes} onChange={(m) => patch({ minutes: m })} options={MINUTES.map((m) => ({ id: m, label: m }))} />
          </div>
          <div className="grid grid-cols-[1fr_6rem] gap-2.5">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-neutral-400">Lesiones o molestias</span>
              <input
                className={inputCls}
                value={about.injuries}
                maxLength={120}
                onChange={(e) => patch({ injuries: e.target.value })}
                placeholder="Ninguna"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-neutral-400">Edad</span>
              <input
                className={inputCls}
                inputMode="numeric"
                value={about.age}
                onChange={(e) => patch({ age: e.target.value.replace(/\D/g, '').slice(0, 2) })}
                placeholder="—"
              />
            </label>
          </div>
        </section>

        {/* Qué incluir */}
        <section className="space-y-3">
          <h2 className="section-label">Qué incluir</h2>
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-neutral-400">Rutinas</p>
            <Chips
              value={scope}
              onChange={setScope}
              options={[{ id: 'all', label: 'Todas' }, ...routines.map((r) => ({ id: r.id, label: r.title }))]}
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-neutral-400">Periodo</p>
            <Chips
              value={String(months)}
              onChange={(v) => setMonths(Number(v) as 1 | 3 | 6)}
              options={[
                { id: '1', label: 'Último mes' },
                { id: '3', label: '3 meses' },
                { id: '6', label: '6 meses' },
              ]}
            />
          </div>
          <ListGroup>
            <label className="flex items-center gap-3 px-4 py-3.5">
              <span className="w-9 h-9 rounded-[10px] bg-amber-950 text-amber-400 flex items-center justify-center shrink-0">
                <Sparkles className="w-[18px] h-[18px]" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] text-white">Instrucciones para la IA</span>
                <span className="block text-xs text-neutral-500">Quítalas si se lo mandas a un entrenador</span>
              </span>
              <input type="checkbox" role="switch" checked={forAI} onChange={(e) => setForAI(e.target.checked)} className="sr-only" />
              <span aria-hidden="true" className={`relative w-[50px] h-[30px] rounded-full transition-colors ${forAI ? 'bg-amber-400' : 'bg-neutral-700'}`}>
                <span className={`absolute top-[3px] w-6 h-6 rounded-full bg-white transition-all ${forAI ? 'left-[23px]' : 'left-[3px]'}`} />
              </span>
            </label>
          </ListGroup>
        </section>

        {/* Vista previa */}
        <section className="space-y-2">
          <button onClick={() => setShowPreview((v) => !v)} className="text-[13px] font-semibold text-amber-400">
            {showPreview ? 'Ocultar vista previa' : 'Ver lo que se va a compartir'}
          </button>
          {showPreview && (
            <pre className="max-h-[50vh] overflow-auto p-3.5 bg-neutral-900 rounded-xl text-xs leading-[18px] text-neutral-300 whitespace-pre-wrap font-sans">
              {text}
            </pre>
          )}
        </section>
      </div>

      {/* Acciones */}
      <div
        className="fixed bottom-0 left-0 right-0 bg-neutral-950/95 backdrop-blur border-t border-neutral-900 px-4 pt-3 space-y-2"
        style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
      >
        {done && (
          <p className="max-w-lg mx-auto text-center text-[13px] text-[#7BD8B1] flex items-center justify-center gap-1.5">
            <Check className="w-4 h-4" />
            {done}
          </p>
        )}
        <div className="max-w-lg mx-auto grid grid-cols-[1fr_auto_auto] gap-2">
          <button onClick={copy} className="h-[52px] rounded-[14px] bg-amber-400 text-neutral-950 text-[15px] font-bold flex items-center justify-center gap-2">
            <Copy className="w-4 h-4" />
            Copiar
          </button>
          <button onClick={share} aria-label="Compartir" className="w-[52px] h-[52px] rounded-[14px] bg-neutral-800 text-white flex items-center justify-center">
            <Share2 className="w-5 h-5" />
          </button>
          <button onClick={download} aria-label="Guardar archivo" className="w-[52px] h-[52px] rounded-[14px] bg-neutral-800 text-white flex items-center justify-center">
            <Download className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
