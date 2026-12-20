import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Link2, Plus, ScanLine, X } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { parseShareCode } from '../../utils/routineShare';

/** Botón + de Rutinas: crear, escanear un QR o pegar un enlace/código */
export const AddRoutineSheet: React.FC<{ open: boolean; onClose: () => void; onCreate: () => void; onCode: (code: string) => void }> = ({
  open,
  onClose,
  onCreate,
  onCode,
}) => {
  const [text, setText] = useState('');
  const [scan, setScan] = useState(false);
  const code = parseShareCode(text);

  useEffect(() => {
    if (!open) {
      setText('');
      setScan(false);
    }
  }, [open]);

  return (
    <>
      <Sheet open={open && !scan} onClose={onClose} title="Añadir rutina">
        <div className="space-y-4">
          <div className="bg-neutral-800/50 rounded-2xl divide-y divide-neutral-800 overflow-hidden">
            {(
              [
                [<Plus key="p" className="w-5 h-5" />, 'Crear rutina nueva', 'Desde cero, eligiendo ejercicios', onCreate],
                [<ScanLine key="s" className="w-5 h-5" />, 'Escanear código QR', 'Con la cámara, del móvil de otra persona', () => setScan(true)],
              ] as [React.ReactNode, string, string, () => void][]
            ).map(([icon, title, sub, fn]) => (
              <button key={title} onClick={fn} className="w-full grid grid-cols-[40px_1fr_16px] gap-3 items-center px-4 py-3.5 text-left active:bg-neutral-800">
                <span className="w-10 h-10 rounded-xl bg-neutral-800 text-amber-400 flex items-center justify-center">{icon}</span>
                <span>
                  <span className="block text-[15px] font-semibold text-white">{title}</span>
                  <span className="block text-xs text-neutral-500">{sub}</span>
                </span>
                <ChevronRight className="w-4 h-4 text-neutral-500" />
              </button>
            ))}
          </div>
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (code) onCode(code);
            }}
          >
            <label htmlFor="share-code" className="flex items-center gap-1.5 text-[13px] font-semibold text-neutral-400">
              <Link2 className="w-4 h-4 text-amber-400" />
              Pegar enlace o código
            </label>
            <div className="flex gap-2">
              <input
                id="share-code"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="K7Q2MX"
                autoCapitalize="characters"
                autoComplete="off"
                className={`flex-1 min-w-0 h-12 px-3.5 rounded-[14px] bg-neutral-800 text-white font-mono text-xl font-bold tracking-[0.15em] placeholder:text-neutral-600 placeholder:tracking-[0.15em] outline-none border ${code ? 'border-amber-400' : 'border-transparent'}`}
              />
              <button type="submit" disabled={!code} className="h-12 px-4 rounded-[14px] bg-amber-400 text-neutral-950 text-[15px] font-bold disabled:opacity-40">
                Abrir
              </button>
            </div>
            <p className="text-xs leading-[17px] text-neutral-500">Te sirve el enlace entero que te pasen por WhatsApp o solo las 6 letras del código.</p>
          </form>
        </div>
      </Sheet>
      {scan && (
        <QrScanner
          onClose={() => setScan(false)}
          onResult={(c) => {
            setScan(false);
            onCode(c);
          }}
        />
      )}
    </>
  );
};

/** Escáner de QR con la cámara (getUserMedia + jsQR) */
const QrScanner: React.FC<{ onClose: () => void; onResult: (code: string) => void }> = ({ onClose, onResult }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no-camera');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (stopped) return;
        const v = videoRef.current!;
        v.srcObject = stream;
        await v.play();
        const jsQR = (await import('jsqr')).default;
        let last = 0;
        const tick = (t: number) => {
          if (stopped) return;
          if (t - last > 180 && v.videoWidth && ctx) {
            last = t;
            const w = 480;
            const h = Math.round((v.videoHeight / v.videoWidth) * w);
            canvas.width = w;
            canvas.height = h;
            ctx.drawImage(v, 0, 0, w, h);
            const img = ctx.getImageData(0, 0, w, h);
            const res = jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
            if (res?.data) {
              const c = parseShareCode(res.data);
              if (c) {
                onResult(c);
                return;
              }
              setHint('Ese QR no es de una rutina de IronTrack.');
            }
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      } catch (e) {
        const name = (e as Error)?.name;
        setError(
          name === 'NotAllowedError'
            ? 'No hay permiso para usar la cámara. Actívalo en Ajustes del móvil › Apps › IronTrack › Permisos.'
            : 'No se puede abrir la cámara. Pide el código de 6 letras y pégalo.'
        );
      }
    })();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onResult]);

  return (
    <div className="fixed inset-0 z-[90] bg-black flex flex-col" role="dialog" aria-label="Escanear código QR">
      <div className="flex items-center justify-between px-4" style={{ paddingTop: 'calc(0.75rem + env(safe-area-inset-top))' }}>
        <span className="text-[15px] font-semibold text-white">Escanear código QR</span>
        <button onClick={onClose} aria-label="Cerrar" className="w-11 h-11 -mr-2 flex items-center justify-center text-white">
          <X className="w-6 h-6" />
        </button>
      </div>
      <div className="flex-1 relative flex items-center justify-center">
        <video ref={videoRef} playsInline muted className="absolute inset-0 w-full h-full object-cover" />
        <div className="relative w-64 h-64 rounded-3xl border-[3px] border-amber-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]" aria-hidden="true" />
      </div>
      <p className="px-6 text-center text-sm text-neutral-300 min-h-[52px]" style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}>
        {error || hint || 'Apunta al código QR de la rutina'}
      </p>
    </div>
  );
};
