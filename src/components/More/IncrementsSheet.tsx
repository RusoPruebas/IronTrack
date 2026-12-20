import React, { useState } from 'react';
import { storage } from '../../utils/storage';
import { Increments } from '../../utils/progression';
import { Sheet } from '../ui/Sheet';

const ROWS: { key: keyof Increments; label: string; hint: string; options: number[] }[] = [
  { key: 'barra', label: 'Barra', hint: 'Lo típico: 2,5 kg (un disco de 1,25 a cada lado)', options: [1, 2, 2.5, 5] },
  { key: 'mancuernas', label: 'Mancuernas', hint: 'Lo típico: 2 kg', options: [1, 2, 2.5, 5] },
  { key: 'maquina', label: 'Máquinas', hint: 'Lo típico: 5 kg (2,5 si es muy ligera)', options: [2.5, 5, 7, 10] },
  { key: 'polea', label: 'Poleas', hint: 'Lo típico: 5 kg (2,5 si es muy ligera)', options: [1.25, 2.5, 5, 7] },
];

const fmt = (n: number) => String(n).replace('.', ',');

/** Más › Saltos de peso: de cuánto en cuánto sube el material de tu gimnasio */
export const IncrementsSheet: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const [inc, setInc] = useState<Increments>(() => storage.getIncrements() || {});
  React.useEffect(() => {
    if (open) setInc(storage.getIncrements() || {});
  }, [open]);

  const set = (key: keyof Increments, value: number | undefined) => {
    const next = { ...inc };
    if (value === undefined) delete next[key];
    else next[key] = value;
    setInc(next);
    storage.saveIncrements(next);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Saltos de peso" subtitle={storage.getCurrentGym() ? `De ${storage.getCurrentGym()!.name}: para que la sobrecarga sugiera pesos que existen` : "Para que la sobrecarga te sugiera pesos que existen en tu gimnasio"}>
      <div className="space-y-4">
        {ROWS.map((r) => (
          <div key={r.key} className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[15px] font-semibold text-white">{r.label}</span>
              <span className="text-xs text-neutral-500 text-right">{r.hint}</span>
            </div>
            <div role="radiogroup" aria-label={r.label} className="grid grid-cols-5 gap-1.5">
              <button
                role="radio"
                aria-checked={inc[r.key] === undefined}
                onClick={() => set(r.key, undefined)}
                className={`h-10 rounded-[10px] text-[13px] font-semibold ${inc[r.key] === undefined ? 'bg-white text-neutral-950' : 'bg-neutral-800 text-neutral-300'}`}
              >
                Auto
              </button>
              {r.options.map((o) => (
                <button
                  key={o}
                  role="radio"
                  aria-checked={inc[r.key] === o}
                  onClick={() => set(r.key, o)}
                  className={`h-10 rounded-[10px] font-mono text-[14px] font-semibold ${inc[r.key] === o ? 'bg-amber-400 text-neutral-950' : 'bg-neutral-800 text-neutral-300'}`}
                >
                  {fmt(o)}
                </button>
              ))}
            </div>
          </div>
        ))}
        <button onClick={onClose} className="w-full h-12 rounded-[14px] bg-amber-400 text-neutral-950 font-bold">
          Listo
        </button>
      </div>
    </Sheet>
  );
};
