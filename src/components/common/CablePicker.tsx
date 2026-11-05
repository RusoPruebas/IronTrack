import React, { useState } from 'react';
import { Cable, Check, ChevronDown, Plus, Trash2, X } from 'lucide-react';
import { CableMachine } from '../../types/gym';
import { storage } from '../../utils/storage';

interface CablePickerProps {
  value?: string;
  onChange: (cableId: string | undefined) => void;
  className?: string;
}

/**
 * Selector de polea. Cada polea del gimnasio puede pesar distinto con el mismo número,
 * así que los pesos anteriores y los récords se guardan por polea.
 */
export const CablePicker: React.FC<CablePickerProps> = ({ value, onChange, className }) => {
  const [open, setOpen] = useState(false);
  const [cables, setCables] = useState<CableMachine[]>(() => storage.getCables());
  const [newName, setNewName] = useState('');

  const current = cables.find((c) => c.id === value);

  const refresh = () => setCables(storage.getCables());

  const handleAdd = () => {
    const name = newName.trim();
    if (!name) return;
    const cable = storage.addCable(name);
    setNewName('');
    refresh();
    onChange(cable.id);
    setOpen(false);
  };

  const handleDelete = (cable: CableMachine) => {
    if (!confirm(`¿Borrar la polea "${cable.name}"? Tu historial se conserva.`)) return;
    storage.deleteCable(cable.id);
    refresh();
    if (value === cable.id) onChange(undefined);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          refresh();
          setOpen(true);
        }}
        className={
          className ||
          `inline-flex max-w-full items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition ${
            current
              ? 'bg-sky-500/10 border-sky-500/30 text-sky-300'
              : 'bg-neutral-950 border-dashed border-neutral-700 text-neutral-400'
          }`
        }
      >
        <Cable className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">{current ? current.name : 'Elegir polea'}</span>
        <ChevronDown className="w-3 h-3 shrink-0 opacity-70" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full sm:max-w-sm bg-neutral-900 border border-neutral-800 rounded-t-3xl sm:rounded-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto"
            style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Cable className="w-4 h-4 text-sky-400" />
                  ¿En qué polea estás?
                </h3>
                <p className="text-[11px] text-neutral-400 mt-0.5">
                  Los pesos anteriores y los récords se guardan por polea.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-8 h-8 shrink-0 rounded-xl bg-neutral-800 text-neutral-400 flex items-center justify-center"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              {cables.map((c) => (
                <div
                  key={c.id}
                  className={`flex items-center gap-2 p-1 rounded-2xl border ${
                    c.id === value ? 'bg-sky-500/10 border-sky-500/40' : 'bg-neutral-950 border-neutral-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onChange(c.id);
                      setOpen(false);
                    }}
                    className="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-2 text-left text-sm font-semibold text-white"
                  >
                    <span
                      className={`w-5 h-5 shrink-0 rounded-full border flex items-center justify-center ${
                        c.id === value ? 'bg-sky-500 border-sky-500 text-neutral-950' : 'border-neutral-600'
                      }`}
                    >
                      {c.id === value && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <span className="truncate">{c.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c)}
                    className="w-9 h-9 shrink-0 rounded-xl text-neutral-500 hover:text-rose-400 flex items-center justify-center"
                    aria-label={`Borrar ${c.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={() => {
                  onChange(undefined);
                  setOpen(false);
                }}
                className={`w-full flex items-center gap-2 px-3.5 py-2.5 rounded-2xl border text-left text-sm ${
                  !value ? 'bg-neutral-800 border-neutral-700 text-white' : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                }`}
              >
                Sin especificar
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-neutral-400">Añadir una polea</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAdd();
                    }
                  }}
                  placeholder="Ej. Polea ancha, Polea del espejo..."
                  maxLength={40}
                  className="flex-1 min-w-0 h-10 bg-neutral-950 border border-neutral-700 focus:border-sky-400 rounded-xl px-3 text-sm text-white outline-none"
                />
                <button
                  type="button"
                  onClick={handleAdd}
                  disabled={!newName.trim()}
                  className="h-10 px-3 shrink-0 rounded-xl bg-sky-500 text-neutral-950 font-bold text-xs flex items-center gap-1 disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" />
                  Añadir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
