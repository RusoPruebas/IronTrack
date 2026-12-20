import React, { useState } from 'react';
import { Check, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { Gym } from '../../types/gym';
import { storage } from '../../utils/storage';
import { Sheet } from '../ui/Sheet';
import { haptics } from '../../utils/haptics';

/**
 * Tus gimnasios: eliges en cuál estás. Las máquinas y poleas guardan pesos por gimnasio;
 * barra, mancuernas y peso corporal valen en todos.
 */
export const GymSheet: React.FC<{ open: boolean; onClose: () => void; onChanged?: () => void }> = ({ open, onClose, onChanged }) => {
  const [gyms, setGyms] = useState<Gym[]>(() => storage.getGyms());
  const [current, setCurrent] = useState<string | null>(() => storage.getCurrentGymId());
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [confirmDel, setConfirmDel] = useState<Gym | null>(null);

  const refresh = () => {
    setGyms(storage.getGyms());
    setCurrent(storage.getCurrentGymId());
    onChanged?.();
  };

  const add = () => {
    const n = name.trim();
    if (!n) return;
    const first = gyms.length === 0;
    const g = storage.addGym(n);
    if (!first) storage.setCurrentGym(g.id);
    setName('');
    haptics.success();
    refresh();
  };

  const pick = (id: string) => {
    storage.setCurrentGym(id);
    haptics.tap();
    refresh();
  };

  const defaultId = gyms[0]?.id;

  return (
    <Sheet open={open} onClose={onClose} title="Tus gimnasios" subtitle="Máquinas y poleas guardan sus pesos en cada gimnasio">
      <div className="space-y-4">
        {gyms.length === 0 ? (
          <p className="text-sm leading-5 text-neutral-400">
            Si entrenas en más de un sitio, crea tus gimnasios. Las máquinas y poleas pesan distinto en cada uno, así que sus pesos y récords se
            guardan aparte. Barra, mancuernas y peso corporal valen en todos. Empieza por el tuyo de siempre: tus entrenos de ahora contarán como
            suyos.
          </p>
        ) : (
          <div className="bg-neutral-800/50 rounded-2xl divide-y divide-neutral-800 overflow-hidden">
            {gyms.map((g) => (
              <div key={g.id} className="flex items-center gap-2 pl-4 pr-2 min-h-[56px]">
                {editing === g.id ? (
                  <form
                    className="flex-1 flex items-center gap-2 py-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (editName.trim()) storage.renameGym(g.id, editName);
                      setEditing(null);
                      refresh();
                    }}
                  >
                    <input
                      autoFocus
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      maxLength={30}
                      aria-label="Nombre del gimnasio"
                      className="flex-1 min-w-0 h-10 px-3 rounded-[10px] bg-neutral-800 text-white text-[15px] outline-none focus:ring-1 focus:ring-amber-400"
                    />
                    <button type="submit" className="h-10 px-3 rounded-[10px] bg-amber-400 text-neutral-950 text-sm font-bold">
                      Guardar
                    </button>
                  </form>
                ) : (
                  <>
                    <button onClick={() => pick(g.id)} className="flex-1 min-w-0 flex items-center gap-3 py-3 text-left" aria-pressed={current === g.id}>
                      <MapPin className={`w-5 h-5 shrink-0 ${current === g.id ? 'text-amber-400' : 'text-neutral-500'}`} />
                      <span className="min-w-0">
                        <span className="block text-[15px] font-semibold text-white truncate">{g.name}</span>
                        <span className="block text-xs text-neutral-500">
                          {current === g.id ? 'Estás aquí' : 'Tocar para entrenar aquí'}
                          {g.id === defaultId && gyms.length > 1 ? ' · el primero' : ''}
                        </span>
                      </span>
                    </button>
                    {current === g.id && <Check className="w-5 h-5 text-amber-400 shrink-0" />}
                    <button
                      onClick={() => {
                        setEditing(g.id);
                        setEditName(g.name);
                      }}
                      aria-label={`Cambiar nombre de ${g.name}`}
                      className="w-10 h-10 flex items-center justify-center text-neutral-400"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {g.id !== defaultId && (
                      <button onClick={() => setConfirmDel(g)} aria-label={`Borrar ${g.name}`} className="w-10 h-10 flex items-center justify-center text-neutral-500">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        )}

        {confirmDel && (
          <div className="p-3.5 rounded-2xl bg-[#3A1414] space-y-2.5">
            <p className="text-[13px] leading-5 text-[#F8C4C0]">
              ¿Borrar <b>{confirmDel.name}</b>? Sus entrenos se quedan en tu historial, pero ya no podrás elegirlo.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  storage.deleteGym(confirmDel.id);
                  setConfirmDel(null);
                  refresh();
                }}
                className="h-9 px-3 rounded-[10px] bg-[#F25C54] text-neutral-950 text-sm font-bold"
              >
                Borrar
              </button>
              <button onClick={() => setConfirmDel(null)} className="h-9 px-3 rounded-[10px] bg-neutral-800 text-white text-sm font-semibold">
                Cancelar
              </button>
            </div>
          </div>
        )}

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={30}
            placeholder={gyms.length === 0 ? 'Nombre de tu gimnasio' : 'Otro gimnasio (p. ej. Madrid)'}
            aria-label="Nombre del gimnasio nuevo"
            className="flex-1 min-w-0 h-12 px-3.5 rounded-[14px] bg-neutral-800 text-white text-[15px] placeholder:text-neutral-500 outline-none focus:ring-1 focus:ring-amber-400"
          />
          <button
            type="submit"
            disabled={!name.trim()}
            className="h-12 px-4 rounded-[14px] bg-amber-400 text-neutral-950 text-[15px] font-bold flex items-center gap-1.5 disabled:opacity-40"
          >
            <Plus className="w-4 h-4" />
            Añadir
          </button>
        </form>

        {gyms.length > 0 && (
          <p className="text-xs leading-[18px] text-neutral-500">
            La primera vez que hagas una máquina o polea en un gimnasio nuevo, te pondrá los pesos del otro como referencia para que los ajustes.
          </p>
        )}
      </div>
    </Sheet>
  );
};
