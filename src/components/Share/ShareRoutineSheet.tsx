import React, { useEffect, useState } from 'react';
import { Copy, Check, Share2 } from 'lucide-react';
import { RoutineTemplate } from '../../types/gym';
import { Sheet } from '../ui/Sheet';
import { createShare, shareLink } from '../../utils/routineShare';
import { readMe } from '../../utils/friendsApi';

/** Compartir rutina: QR, código y enlace */
export const ShareRoutineSheet: React.FC<{ routine: RoutineTemplate | null; onClose: () => void }> = ({ routine, onClose }) => {
  const [withWeights, setWithWeights] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!routine) return;
    let alive = true;
    setCode(null);
    setQr(null);
    setError(null);
    const me = readMe();
    createShare(routine, withWeights, me?.display_name || me?.username)
      .then(async (c) => {
        if (!alive) return;
        setCode(c);
        const QR = await import('qrcode');
        const svg = await QR.toString(shareLink(c), { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0B0B0C', light: '#FFFFFF' } });
        if (alive) setQr(svg);
      })
      .catch(() => alive && setError('No se ha podido crear el código. Revisa tu conexión e inténtalo otra vez.'));
    return () => {
      alive = false;
    };
  }, [routine, withWeights]);

  if (!routine) return null;
  const link = code ? shareLink(code) : '';
  const msg = code ? `Te paso mi rutina «${routine.title}» de IronTrack: ${link} (código ${code})` : '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = link;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const send = async () => {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({ title: routine.title, text: msg });
        return;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return;
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  };

  return (
    <Sheet open={!!routine} onClose={onClose} title={`Compartir ${routine.title}`} subtitle={`${routine.exercises.length} ejercicios con sus series, reps, descansos y notas. Quien la abra la guarda en sus rutinas.`}>
      <div className="space-y-4">
        <div className="mx-auto w-fit p-3.5 bg-white rounded-[22px] flex flex-col items-center gap-2">
          <div className="w-44 h-44 flex items-center justify-center" aria-label={code ? `Código QR de la rutina, código ${code}` : 'Creando código'}>
            {qr ? (
              <span className="block w-44 h-44 [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: qr }} />
            ) : error ? (
              <span className="text-center text-xs text-neutral-600 px-2">Sin conexión</span>
            ) : (
              <span className="w-8 h-8 rounded-full border-[3px] border-neutral-300 border-t-neutral-900 animate-spin" />
            )}
          </div>
          <span className="font-mono text-[22px] font-bold tracking-[0.18em] text-neutral-950 min-h-7">{code || '······'}</span>
        </div>

        {error && <p className="text-[13px] text-[#F27A73] text-center">{error}</p>}

        <div className="flex items-center gap-2 pl-3.5 pr-1.5 py-1.5 bg-neutral-800 rounded-[14px]">
          <span className="flex-1 min-w-0 text-[13px] text-neutral-300 truncate">{link ? link.replace('https://', '') : 'Creando enlace…'}</span>
          <button
            disabled={!code}
            onClick={copy}
            className="h-9 px-3.5 rounded-[10px] bg-neutral-700 text-white text-[13px] font-semibold flex items-center gap-1.5 disabled:opacity-40"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copiado' : 'Copiar'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 px-0.5">
          <span>
            <span className="block text-[15px] font-semibold text-white">Incluir mis pesos</span>
            <span className="block text-xs text-neutral-500">Si no, le salen los de su última vez</span>
          </span>
          <button
            role="switch"
            aria-checked={withWeights}
            aria-label="Incluir mis pesos"
            onClick={() => setWithWeights((v) => !v)}
            className={`w-[51px] h-[31px] p-0.5 rounded-full shrink-0 flex transition-colors ${withWeights ? 'bg-amber-400 justify-end' : 'bg-neutral-700 justify-start'}`}
          >
            <span className="w-[27px] h-[27px] rounded-full bg-white" />
          </button>
        </div>

        <button
          disabled={!code}
          onClick={send}
          className="w-full h-[52px] rounded-[14px] bg-amber-400 text-neutral-950 text-base font-bold flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Share2 className="w-5 h-5" />
          Enviar enlace
        </button>
      </div>
    </Sheet>
  );
};
