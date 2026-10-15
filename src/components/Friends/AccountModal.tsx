import React, { useState } from 'react';
import { X, Cloud, CloudUpload, CloudDownload, LogOut, KeyRound, Loader2, Users } from 'lucide-react';
import { friendsApi, FriendsError, timeAgo } from '../../utils/friendsApi';
import { useMe } from './friendsStore';
import { AvatarPicker, ErrorBox } from './shared';

interface Props {
  onClose: () => void;
  onDataChanged: () => void;
  onGoToFriends: () => void;
}

const inputCls =
  'w-full bg-neutral-950 border border-neutral-800 focus:border-amber-400 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-neutral-600 outline-none';

const fmtBytes = (b?: number | null) => (!b ? '' : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1000))} KB`);

export const AccountModal: React.FC<Props> = ({ onClose, onDataChanged, onGoToFriends }) => {
  const me = useMe();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [auto, setAuto] = useState(() => friendsApi.getCloudSettings().autoBackup);
  const [name, setName] = useState(me?.display_name || '');
  const [avatar, setAvatar] = useState(me?.avatar || '💪');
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
    } catch (e) {
      setError(e instanceof FriendsError ? e.message : e instanceof Error ? e.message : 'Algo ha fallado.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div
        className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-neutral-950 border border-neutral-800 rounded-t-3xl sm:rounded-3xl p-4 space-y-4"
        style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Cloud className="w-5 h-5 text-sky-300" /> Cuenta y copia en la nube
          </h2>
          <button onClick={onClose} className="p-2 rounded-xl bg-neutral-900 text-neutral-400" aria-label="Cerrar">
            <X className="w-5 h-5" />
          </button>
        </div>

        {!me ? (
          <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-2xl space-y-3">
            <p className="text-sm text-neutral-300">
              Para guardar tu copia en la nube y añadir amigos necesitas una cuenta (solo usuario y contraseña).
            </p>
            <button
              onClick={onGoToFriends}
              className="w-full py-3 rounded-xl bg-amber-400 text-neutral-950 text-sm font-black flex items-center justify-center gap-2"
            >
              <Users className="w-4 h-4" /> Crear cuenta o entrar
            </button>
          </div>
        ) : (
          <>
            {notice && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-emerald-300 text-xs">{notice}</div>
            )}
            <ErrorBox msg={error} />

            {/* Copia */}
            <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-2xl space-y-3">
              <div>
                <p className="text-sm font-bold text-white">Copia en la nube</p>
                <p className="text-xs text-neutral-400 mt-0.5">
                  {me.backup_updated_at
                    ? `Última copia ${timeAgo(me.backup_updated_at)} · ${fmtBytes(me.backup_bytes)}`
                    : 'Todavía no hay ninguna copia guardada.'}
                </p>
              </div>
              <label className="flex items-center justify-between gap-3">
                <span className="text-xs text-neutral-300">
                  Copia automática
                  <span className="block text-[11px] text-neutral-500">Al terminar cada entreno y al abrir la app</span>
                </span>
                <input
                  type="checkbox"
                  checked={auto}
                  onChange={(e) => {
                    setAuto(e.target.checked);
                    friendsApi.saveCloudSettings({ autoBackup: e.target.checked });
                  }}
                  className="w-5 h-5 accent-amber-400"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => run('up', () => friendsApi.backupNow(), 'Copia guardada en la nube ✅')}
                  disabled={!!busy}
                  className="py-2.5 rounded-xl bg-sky-400 text-neutral-950 text-xs font-black flex items-center justify-center gap-1.5"
                >
                  {busy === 'up' ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
                  Guardar ahora
                </button>
                <button
                  onClick={() => setConfirmRestore(true)}
                  disabled={!!busy || !me.backup_updated_at}
                  className="py-2.5 rounded-xl bg-neutral-800 text-neutral-200 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <CloudDownload className="w-4 h-4" /> Recuperar
                </button>
              </div>
              {confirmRestore && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-2">
                  <p className="text-xs text-rose-200">
                    Se sustituirán las rutinas, el historial y los récords de este móvil por los de la copia. ¿Seguro?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() =>
                        run(
                          'down',
                          async () => {
                            await friendsApi.restoreBackup();
                            setConfirmRestore(false);
                            onDataChanged();
                          },
                          'Copia recuperada ✅'
                        )
                      }
                      className="py-2 rounded-lg bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      {busy === 'down' && <Loader2 className="w-4 h-4 animate-spin" />}Sí, recuperar
                    </button>
                    <button
                      onClick={() => setConfirmRestore(false)}
                      className="py-2 rounded-lg bg-neutral-800 text-neutral-300 text-xs font-bold"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Perfil */}
            <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-2xl space-y-3">
              <p className="text-sm font-bold text-white">
                Perfil <span className="text-neutral-500 font-normal text-xs">@{me.username}</span>
              </p>
              <input className={inputCls} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
              <AvatarPicker value={avatar} onChange={setAvatar} />
              <button
                onClick={() => run('prof', () => friendsApi.updateProfile(name, avatar), 'Perfil actualizado ✅')}
                disabled={!!busy || !name.trim()}
                className="w-full py-2.5 rounded-xl bg-neutral-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                {busy === 'prof' && <Loader2 className="w-4 h-4 animate-spin" />}Guardar perfil
              </button>
            </div>

            {/* Contraseña */}
            <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-2xl space-y-3">
              <button onClick={() => setShowPass((v) => !v)} className="text-sm font-bold text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-neutral-400" /> Cambiar contraseña
              </button>
              {showPass && (
                <>
                  <input
                    className={inputCls}
                    type="password"
                    placeholder="Contraseña actual"
                    value={oldPass}
                    onChange={(e) => setOldPass(e.target.value)}
                    autoComplete="current-password"
                  />
                  <input
                    className={inputCls}
                    type="password"
                    placeholder="Nueva (mínimo 6)"
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    autoComplete="new-password"
                  />
                  <button
                    onClick={() =>
                      run(
                        'pass',
                        async () => {
                          await friendsApi.changePassword(oldPass, newPass);
                          setOldPass('');
                          setNewPass('');
                          setShowPass(false);
                        },
                        'Contraseña cambiada ✅'
                      )
                    }
                    disabled={!!busy || newPass.length < 6 || !oldPass}
                    className="w-full py-2.5 rounded-xl bg-neutral-800 text-white text-xs font-bold disabled:opacity-40"
                  >
                    Cambiar
                  </button>
                </>
              )}
            </div>

            <button
              onClick={() =>
                run(
                  'out',
                  async () => {
                    await friendsApi.logout();
                  },
                  'Sesión cerrada. Tus datos siguen en este móvil.'
                )
              }
              className="w-full py-3 rounded-2xl bg-neutral-900 border border-neutral-800 text-rose-300 text-xs font-bold flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" /> Cerrar sesión
            </button>
          </>
        )}
      </div>
    </div>
  );
};
