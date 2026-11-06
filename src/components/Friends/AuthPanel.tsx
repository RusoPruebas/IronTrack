import React, { useMemo, useState } from 'react';
import { Loader2, CloudDownload, Cloud } from 'lucide-react';
import { friendsApi, FriendsError, Me, timeAgo } from '../../utils/friendsApi';
import { storage } from '../../utils/storage';
import { Gender } from '../../types/gym';
import { ErrorBox, PhotoPicker } from './shared';
import { Segmented } from '../ui/Sheet';
import { haptics } from '../../utils/haptics';

interface Props {
  /** restored = se ha cargado la copia de la nube en este móvil */
  onLoggedIn: (me: Me, info: { isNew: boolean; restored: boolean }) => void;
  onOpenLiveDuel?: () => void;
  welcome?: boolean;
  onSkip?: () => void;
}

const inputCls =
  'w-full h-[50px] bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl px-3.5 text-base text-white placeholder-neutral-500 outline-none';

const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const SAMPLE_NAMES = ['Álex', 'Lucía', 'Marcos', 'Sara', 'Javi', 'Paula', 'Dani', 'Nerea', 'Hugo', 'Irene'];
const SAMPLE_WORDS = ['bestia', 'titan', 'hierro', 'lobo', 'toro', 'rayo', 'acero', 'oso', 'tanque', 'fiera'];

export const AuthPanel: React.FC<Props> = ({ onLoggedIn, onOpenLiveDuel }) => {
  const profile = storage.getUserProfile();
  const hasLocalData = storage.getWorkoutHistory().length > 0;
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [photo, setPhoto] = useState('');
  const [bodyWeight, setBodyWeight] = useState(profile.bodyWeight ? String(profile.bodyWeight) : '');
  const [gender, setGender] = useState<Gender>(profile.gender || 'male');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoreStep, setRestoreStep] = useState<{ me: Me; at: string } | null>(null);

  const placeholders = useMemo(
    () => ({ name: `Ej. ${pick(SAMPLE_NAMES)}`, user: `${pick(SAMPLE_WORDS)}_${10 + Math.floor(Math.random() * 90)}` }),
    []
  );

  const cleanUser = (v: string) => v.toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_.]/g, '').slice(0, 20);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'register') {
        let me = await friendsApi.register(username, displayName || username, password, '💪');
        if (photo) me = await friendsApi.setPhoto(photo).catch(() => me);
        // Solo se actualiza el perfil (peso y sexo); rutinas e historial no se tocan
        const bw = parseFloat(bodyWeight.replace(',', '.'));
        storage.saveUserProfile({
          ...storage.getUserProfile(),
          bodyWeight: bw >= 30 && bw <= 250 ? bw : profile.bodyWeight,
          gender,
          name: me.display_name,
        });
        haptics.success();
        onLoggedIn(me, { isNew: true, restored: false });
        return;
      }
      const me = await friendsApi.login(username, password);
      // Móvil vacío: se cargan directamente tus datos de la nube (luego se mantienen sincronizados)
      if (storage.getWorkoutHistory().length === 0) {
        const fresh = await friendsApi.refreshMe().catch(() => null);
        if (fresh?.backup_updated_at) {
          const ok = await friendsApi.restoreBackup().then(() => true).catch(() => false);
          if (ok) {
            storage.rebuildPersonalRecords();
            onLoggedIn(fresh, { isNew: false, restored: true });
            return;
          }
          setRestoreStep({ me: fresh, at: fresh.backup_updated_at });
          return;
        }
      }
      onLoggedIn(me, { isNew: false, restored: false });
    } catch (err) {
      setError(err instanceof FriendsError ? err.message : 'No se ha podido conectar. Revisa tu internet.');
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    if (!restoreStep) return;
    setBusy(true);
    setError(null);
    try {
      await friendsApi.restoreBackup();
      onLoggedIn(restoreStep.me, { isNew: false, restored: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se ha podido recuperar la copia.');
      setBusy(false);
    }
  };

  if (restoreStep) {
    return (
      <div className="animate-screen flex flex-col gap-6 pt-10">
        <span className="w-14 h-14 rounded-2xl bg-[#0F2A20] text-[#3FB68B] flex items-center justify-center">
          <Cloud className="w-7 h-7" />
        </span>
        <div className="space-y-2">
          <h1 className="text-[28px] leading-9 font-bold tracking-tight">Tienes una copia en la nube</h1>
          <p className="text-[15px] leading-6 text-neutral-400">
            Guardada {timeAgo(restoreStep.at)}. ¿La cargamos en este móvil? Recuperarás tus rutinas, historial y récords.
          </p>
        </div>
        <ErrorBox msg={error} />
        <div className="space-y-2.5">
          <button
            onClick={restore}
            disabled={busy}
            className="w-full h-[54px] rounded-[14px] bg-amber-400 text-neutral-950 text-base font-bold flex items-center justify-center gap-2"
          >
            {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <CloudDownload className="w-5 h-5" />}
            Recuperar mi copia
          </button>
          <button
            onClick={() => onLoggedIn(restoreStep.me, { isNew: false, restored: false })}
            disabled={busy}
            className="w-full h-12 rounded-[14px] text-neutral-300 text-[15px] font-semibold"
          >
            Empezar de cero en este móvil
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-screen flex flex-col gap-7 pt-4">
      <div className="flex flex-col gap-4">
        <img src="/icon.svg" alt="" className="w-14 h-14 rounded-2xl" />
        <div className="space-y-2">
          <h1 className="text-[30px] leading-9 font-bold tracking-tight">
            Entrena con
            <br />
            tu gente
          </h1>
          <p className="text-[15px] leading-6 text-neutral-400">
            Registra tus entrenos, compara rangos con tus amigos y guarda todo en la nube.
          </p>
        </div>
      </div>

      <Segmented
        label="Acceso"
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError(null);
        }}
        options={[
          { id: 'register', label: 'Crear cuenta' },
          { id: 'login', label: 'Ya tengo cuenta' },
        ]}
      />

      <form onSubmit={submit} className="flex flex-col gap-3.5">
        {mode === 'register' && (
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-neutral-400">Tu nombre (lo verán tus amigos)</span>
            <input
              className={inputCls}
              value={displayName}
              maxLength={30}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={placeholders.name}
              autoComplete="nickname"
            />
          </label>
        )}

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-neutral-400">Usuario</span>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500">@</span>
            <input
              className={`${inputCls} pl-8`}
              value={username}
              onChange={(e) => setUsername(cleanUser(e.target.value))}
              placeholder={placeholders.user}
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="username"
              required
            />
          </div>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-neutral-400">Contraseña</span>
          <input
            className={inputCls}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Mínimo 6 caracteres"
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            required
          />
        </label>

        {mode === 'register' && (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-neutral-400">Peso corporal (kg)</span>
                <input
                  className={inputCls}
                  inputMode="decimal"
                  value={bodyWeight}
                  onChange={(e) => setBodyWeight(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 5))}
                  placeholder="75"
                />
              </label>
              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-neutral-400">Sexo</span>
                <div className="h-[50px] grid grid-cols-2 p-[3px] border border-neutral-700 rounded-xl bg-neutral-900">
                  {(
                    [
                      ['male', 'Hombre'],
                      ['female', 'Mujer'],
                    ] as const
                  ).map(([g, label]) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGender(g)}
                      aria-pressed={gender === g}
                      className={`rounded-[9px] text-sm ${gender === g ? 'bg-neutral-700 text-white font-semibold' : 'text-neutral-400'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <PhotoPicker user={{ display_name: displayName || username || '?', username, photo }} onChange={setPhoto} />
            <p className="text-xs leading-[18px] text-neutral-400">
              La cuenta no usa email: apunta tu contraseña, no se puede recuperar. El peso y el sexo sirven para calcular tus
              rangos.
            </p>
          </>
        )}

        <ErrorBox msg={error} />

        <button
          type="submit"
          disabled={busy || username.length < 3 || password.length < 6}
          className="mt-1 h-[54px] rounded-[14px] bg-amber-400 text-neutral-950 font-bold text-base disabled:opacity-40 flex items-center justify-center gap-2"
        >
          {busy && <Loader2 className="w-5 h-5 animate-spin" />}
          {mode === 'register' ? 'Crear cuenta' : 'Entrar'}
        </button>
        {hasLocalData && (
          <p className="text-center text-xs text-neutral-500">Tus rutinas y entrenos de este móvil se mantienen.</p>
        )}
      </form>

      {onOpenLiveDuel && (
        <button type="button" onClick={onOpenLiveDuel} className="text-[13px] font-semibold text-neutral-400">
          Duelo en vivo con código
        </button>
      )}
    </div>
  );
};
