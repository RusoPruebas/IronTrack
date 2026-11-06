import React, { useState } from 'react';
import { ChevronLeft, Cloud, CloudOff, LogOut, Lock, Loader2, Check } from 'lucide-react';
import { friendsApi, FriendsError, timeAgo } from '../../utils/friendsApi';
import { useMe } from './friendsStore';
import { Avatar, ErrorBox, PhotoPicker } from './shared';
import { ListGroup, MenuRow, Sheet } from '../ui/Sheet';

interface Props {
  onClose: () => void;
  onDataChanged: () => void;
  onGoToFriends: () => void;
}

const inputCls =
  'w-full h-12 bg-neutral-950 border border-neutral-700 focus:border-amber-400 rounded-xl px-3.5 text-[15px] text-white placeholder-neutral-500 outline-none';

const fmtBytes = (b?: number | null) => (!b ? '' : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1000))} KB`);

/** Pantalla "Cuenta y copia en la nube" */
export const AccountModal: React.FC<Props> = ({ onClose, onDataChanged }) => {
  const me = useMe();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [auto, setAuto] = useState(() => friendsApi.getCloudSettings().autoBackup);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(me?.display_name || '');
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');

  const run = async (id: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(id);
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(ok);
      return true;
    } catch (e) {
      setError(e instanceof FriendsError ? e.message : e instanceof Error ? e.message : 'Algo ha fallado.');
      return false;
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-neutral-950 overflow-y-auto animate-screen">
      <div
        className="max-w-lg mx-auto px-4 space-y-5"
        style={{ paddingTop: 'calc(0.75rem + env(safe-area-inset-top))', paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
      >
        <button onClick={onClose} className="h-11 -ml-1 flex items-center gap-0.5 text-neutral-400 text-[15px]">
          <ChevronLeft className="w-5 h-5" />
          Más
        </button>

        {me && (
          <div className="flex flex-col items-center gap-2.5">
            <Avatar user={me} size="xl" />
            <div className="text-center">
              <p className="text-xl font-bold">{me.display_name}</p>
              <p className="text-[13px] text-neutral-400">@{me.username}</p>
            </div>
            <button
              onClick={() => {
                setName(me.display_name);
                setEditing(true);
              }}
              className="h-[34px] px-3.5 rounded-[10px] border border-neutral-700 text-neutral-300 text-[13px]"
            >
              Editar perfil
            </button>
          </div>
        )}

        {notice && (
          <div className="p-3 rounded-xl bg-[#0F2A20] text-[#7BD8B1] text-[13px] flex items-center gap-2">
            <Check className="w-4 h-4" />
            {notice}
          </div>
        )}
        <ErrorBox msg={error} />

        {me && (
          <section className="space-y-2">
            <h2 className="section-label px-1">Nube y otros móviles</h2>
            <ListGroup>
              <div className="flex items-center gap-3 px-4 py-3.5">
                <span
                  className={`w-9 h-9 rounded-[10px] flex items-center justify-center ${
                    me.backup_updated_at ? 'bg-[#0F2A20] text-[#3FB68B]' : 'bg-neutral-800 text-neutral-400'
                  }`}
                >
                  {me.backup_updated_at ? <Cloud className="w-5 h-5" /> : <CloudOff className="w-5 h-5" />}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-semibold">{me.backup_updated_at ? 'Sincronizado' : 'Sin sincronizar todavía'}</span>
                  <span className="block text-[13px] text-neutral-400">
                    {me.backup_updated_at
                      ? `Última vez ${timeAgo(me.backup_updated_at)} · ${fmtBytes(me.backup_bytes)}`
                      : 'Pulsa «Sincronizar» para subir tus datos'}
                  </span>
                </span>
              </div>
              <label className="flex items-center gap-3 px-4 py-3.5">
                <span className="flex-1">
                  <span className="block text-[15px]">Sincronizar solo</span>
                  <span className="block text-xs text-neutral-500">Al abrir la app, al volver a ella y al terminar un entreno</span>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={auto}
                  onChange={(e) => {
                    setAuto(e.target.checked);
                    friendsApi.saveCloudSettings({ autoBackup: e.target.checked });
                  }}
                  className="sr-only peer"
                />
                <span
                  aria-hidden="true"
                  className={`relative w-[50px] h-[30px] rounded-full transition-colors ${auto ? 'bg-[#3FB68B]' : 'bg-neutral-700'}`}
                >
                  <span className={`absolute top-[3px] w-6 h-6 rounded-full bg-white transition-all ${auto ? 'left-[23px]' : 'left-[3px]'}`} />
                </span>
              </label>
              <div className="grid grid-cols-2 gap-2 p-3">
                <button
                  onClick={async () => {
                    let got = false;
                    const ok = await run('up', async () => {
                      got = (await friendsApi.backupNow()).changedLocal;
                    }, 'Sincronizado');
                    if (ok && got) onDataChanged();
                  }}
                  disabled={!!busy}
                  className="h-11 rounded-xl bg-neutral-100 text-neutral-950 text-sm font-bold flex items-center justify-center gap-1.5"
                >
                  {busy === 'up' && <Loader2 className="w-4 h-4 animate-spin" />}Sincronizar
                </button>
                <button
                  onClick={() => setConfirmRestore(true)}
                  disabled={!!busy || !me.backup_updated_at}
                  className="h-11 rounded-xl bg-neutral-800 text-white text-sm font-semibold disabled:opacity-40"
                >
                  Recuperar
                </button>
              </div>
            </ListGroup>
            <p className="px-1 text-xs leading-[18px] text-neutral-500">
              Entra con tu cuenta en otro móvil y tendrás lo mismo en los dos: se juntan los entrenos y, si editas una rutina en los
              dos, se queda el último cambio. «Recuperar» sustituye todo lo de este móvil por la nube.
            </p>
          </section>
        )}

        {me && (
          <section className="space-y-2">
            <h2 className="section-label px-1">Seguridad</h2>
            <ListGroup>
              <MenuRow icon={<Lock className="w-5 h-5" />} label="Cambiar contraseña" chevron onClick={() => setShowPass(true)} />
              <MenuRow
                icon={<LogOut className="w-5 h-5" />}
                label="Cerrar sesión"
                danger
                onClick={() => run('out', () => friendsApi.logout(), 'Sesión cerrada')}
              />
            </ListGroup>
            <p className="px-1 text-xs text-neutral-500">Al cerrar sesión, tus datos siguen en este móvil.</p>
          </section>
        )}
      </div>

      {/* Editar perfil */}
      <Sheet open={editing} onClose={() => setEditing(false)} title="Editar perfil">
        {me && (
          <div className="space-y-4">
            <PhotoPicker
              user={me}
              busy={busy === 'photo'}
              onChange={(p) => {
                run('photo', () => friendsApi.setPhoto(p), p ? 'Foto actualizada' : 'Foto quitada');
              }}
            />
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-neutral-400">Nombre</span>
              <input className={inputCls} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
            </label>
            <button
              onClick={async () => {
                if (await run('prof', () => friendsApi.updateProfile(name, me.avatar), 'Perfil actualizado')) setEditing(false);
              }}
              disabled={!!busy || !name.trim()}
              className="w-full h-12 rounded-[14px] bg-amber-400 text-neutral-950 text-[15px] font-bold flex items-center justify-center gap-2 disabled:opacity-40"
            >
              {busy === 'prof' && <Loader2 className="w-4 h-4 animate-spin" />}Guardar
            </button>
          </div>
        )}
      </Sheet>

      {/* Recuperar copia */}
      <Sheet
        open={confirmRestore}
        onClose={() => setConfirmRestore(false)}
        title="¿Recuperar la copia?"
        subtitle="Se sustituirán las rutinas, el historial y los récords de este móvil por los de la copia."
      >
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setConfirmRestore(false)} className="h-12 rounded-xl bg-neutral-800 text-white text-sm font-semibold">
            Cancelar
          </button>
          <button
            onClick={async () => {
              const ok = await run('down', () => friendsApi.restoreBackup(), 'Copia recuperada');
              setConfirmRestore(false);
              if (ok) onDataChanged();
            }}
            className="h-12 rounded-xl bg-[#E5484D] text-white text-sm font-bold flex items-center justify-center gap-1.5"
          >
            {busy === 'down' && <Loader2 className="w-4 h-4 animate-spin" />}Sí, recuperar
          </button>
        </div>
      </Sheet>

      {/* Contraseña */}
      <Sheet open={showPass} onClose={() => setShowPass(false)} title="Cambiar contraseña">
        <div className="space-y-3">
          <input
            className={inputCls}
            type="password"
            placeholder="Contraseña actual"
            aria-label="Contraseña actual"
            value={oldPass}
            onChange={(e) => setOldPass(e.target.value)}
            autoComplete="current-password"
          />
          <input
            className={inputCls}
            type="password"
            placeholder="Nueva (mínimo 6)"
            aria-label="Contraseña nueva"
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
            autoComplete="new-password"
          />
          <button
            onClick={async () => {
              const ok = await run('pass', () => friendsApi.changePassword(oldPass, newPass), 'Contraseña cambiada');
              if (ok) {
                setOldPass('');
                setNewPass('');
                setShowPass(false);
              }
            }}
            disabled={!!busy || newPass.length < 6 || !oldPass}
            className="w-full h-12 rounded-[14px] bg-amber-400 text-neutral-950 text-[15px] font-bold disabled:opacity-40"
          >
            Cambiar
          </button>
        </div>
      </Sheet>
    </div>
  );
};
