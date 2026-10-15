import React, { useMemo, useState } from 'react';
import { Users, Cloud, Trophy, Swords, Loader2, CloudDownload } from 'lucide-react';
import { friendsApi, FriendsError, Me, timeAgo } from '../../utils/friendsApi';
import { storage } from '../../utils/storage';
import { Gender } from '../../types/gym';
import { AvatarPicker, ErrorBox } from './shared';

interface Props {
  /** restored = se ha cargado la copia de la nube en este móvil */
  onLoggedIn: (me: Me, info: { isNew: boolean; restored: boolean }) => void;
  onOpenLiveDuel?: () => void;
  /** Pantalla de bienvenida (al abrir la app sin sesión) */
  welcome?: boolean;
  onSkip?: () => void;
}

const inputCls =
  'w-full bg-neutral-950 border border-neutral-800 focus:border-amber-400 rounded-xl px-3.5 py-3 text-sm text-white placeholder-neutral-600 outline-none';

const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const SAMPLE_NAMES = ['Álex', 'Lucía', 'Marcos', 'Sara', 'Javi', 'Paula', 'Dani', 'Nerea', 'Hugo', 'Irene'];
const SAMPLE_WORDS = ['bestia', 'titan', 'hierro', 'lobo', 'toro', 'rayo', 'acero', 'oso', 'tanque', 'fiera'];

export const AuthPanel: React.FC<Props> = ({ onLoggedIn, onOpenLiveDuel, welcome, onSkip }) => {
  const profile = storage.getUserProfile();
  const hasLocalData = storage.getWorkoutHistory().length > 0;
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [avatar, setAvatar] = useState('💪');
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
        const me = await friendsApi.register(username, displayName || username, password, avatar);
        // Solo se actualiza el perfil (peso y sexo); rutinas e historial no se tocan
        const bw = parseFloat(bodyWeight.replace(',', '.'));
        storage.saveUserProfile({
          ...storage.getUserProfile(),
          bodyWeight: bw >= 30 && bw <= 250 ? bw : profile.bodyWeight,
          gender,
          name: me.display_name,
        });
        onLoggedIn(me, { isNew: true, restored: false });
        return;
      }
      const me = await friendsApi.login(username, password);
      // En un móvil sin entrenos, si hay copia en la nube, ofrecer recuperarla
      if (storage.getWorkoutHistory().length === 0) {
        const fresh = await friendsApi.refreshMe().catch(() => null);
        if (fresh?.backup_updated_at) {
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
      <div className={`space-y-4 ${welcome ? '' : 'pb-24'}`}>
        <div className="p-5 bg-sky-500/10 border border-sky-400/30 rounded-3xl space-y-3">
          <p className="text-base font-black text-white flex items-center gap-2">
            <Cloud className="w-5 h-5 text-sky-300" /> Tienes una copia en la nube
          </p>
          <p className="text-sm text-neutral-300">
            Guardada {timeAgo(restoreStep.at)}. ¿La cargamos en este móvil? Recuperarás tus rutinas, historial y récords.
          </p>
          <ErrorBox msg={error} />
          <button
            onClick={restore}
            disabled={busy}
            className="w-full py-3.5 rounded-2xl bg-sky-400 text-neutral-950 text-sm font-black flex items-center justify-center gap-2"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudDownload className="w-4 h-4" />}
            Recuperar mi copia
          </button>
          <button
            onClick={() => onLoggedIn(restoreStep.me, { isNew: false, restored: false })}
            disabled={busy}
            className="w-full py-3 rounded-2xl bg-neutral-900 border border-neutral-800 text-neutral-300 text-xs font-bold"
          >
            Empezar de cero en este móvil
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`space-y-5 ${welcome ? '' : 'pb-24'}`}>
      {welcome ? (
        <div className="text-center space-y-3 pt-4">
          <img src="/icon.svg" alt="" className="w-20 h-20 rounded-3xl mx-auto shadow-lg shadow-amber-400/20" />
          <div>
            <h1 className="text-2xl font-black text-white tracking-tight">IronTrack Pro</h1>
            <p className="text-xs text-neutral-400 mt-1">
              Crea tu cuenta para entrenar con tus amigos, comparar rangos y tener tu copia en la nube.
            </p>
          </div>
          {hasLocalData && (
            <p className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-400/30 rounded-xl px-3 py-2">
              Tus rutinas y entrenos de este móvil se mantienen tal cual.
            </p>
          )}
        </div>
      ) : (
        <div className="p-5 bg-gradient-to-br from-amber-500/15 via-neutral-900 to-neutral-900 border border-amber-500/25 rounded-3xl space-y-4">
          <div>
            <h1 className="text-xl font-black text-white tracking-tight">Amigos</h1>
            <p className="text-xs text-neutral-400 mt-1">
              Crea tu cuenta para entrenar con tu gente. Tus amigos solo ven tus récords, tus rangos y el resumen de tus
              entrenos.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] text-neutral-300">
            {[
              [Users, 'Añade amigos por usuario'],
              [Trophy, 'Compara rangos y récords'],
              [Swords, 'Retos a duelo en directo'],
              [Cloud, 'Copia en la nube'],
            ].map(([Icon, text], i) => {
              const I = Icon as typeof Users;
              return (
                <div key={i} className="flex items-center gap-2 p-2 rounded-xl bg-neutral-950/60 border border-neutral-800">
                  <I className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{text as string}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex p-1 bg-neutral-900 border border-neutral-800 rounded-2xl">
        {(
          [
            ['register', 'Crear cuenta'],
            ['login', 'Ya tengo cuenta'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setMode(id);
              setError(null);
            }}
            className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition ${
              mode === id ? 'bg-amber-400 text-neutral-950' : 'text-neutral-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="space-y-3.5">
        {mode === 'register' && (
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-neutral-400">Tu nombre (lo verán tus amigos)</span>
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

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-neutral-400">Usuario</span>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500 text-sm">@</span>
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
          {mode === 'register' && (
            <span className="text-[11px] text-neutral-500">
              Con este nombre te añadirán tus amigos. Letras, números, punto o guion bajo.
            </span>
          )}
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-neutral-400">Contraseña</span>
          <input
            className={inputCls}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Mínimo 6 caracteres"
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            required
          />
          {mode === 'register' && (
            <span className="text-[11px] text-amber-300/90">
              Apúntala: la cuenta no usa email, así que no se puede recuperar si la olvidas.
            </span>
          )}
        </label>

        {mode === 'register' && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-neutral-400">Peso corporal (kg)</span>
                <input
                  className={inputCls}
                  inputMode="decimal"
                  value={bodyWeight}
                  onChange={(e) => setBodyWeight(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 5))}
                  placeholder="75"
                />
              </label>
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-neutral-400 block">Sexo</span>
                <div className="flex p-1 bg-neutral-950 border border-neutral-800 rounded-xl h-[46px]">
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
                      className={`flex-1 rounded-lg text-xs font-bold ${
                        gender === g ? 'bg-neutral-800 text-white' : 'text-neutral-500'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <p className="text-[11px] text-neutral-500 -mt-1.5">
              Se usan para calcular tus rangos de fuerza. Puedes cambiarlos cuando quieras en Progreso → Rangos.
            </p>
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-neutral-400">Avatar</span>
              <AvatarPicker value={avatar} onChange={setAvatar} />
            </div>
          </>
        )}

        <ErrorBox msg={error} />

        <button
          type="submit"
          disabled={busy || username.length < 3 || password.length < 6}
          className="w-full py-3.5 rounded-2xl bg-amber-400 text-neutral-950 font-black text-sm disabled:opacity-40 flex items-center justify-center gap-2"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          {mode === 'register' ? 'Crear cuenta' : 'Entrar'}
        </button>
      </form>

      {onSkip && (
        <button
          type="button"
          onClick={onSkip}
          className="w-full py-2 text-xs font-semibold text-neutral-500 hover:text-neutral-300"
        >
          Entrar sin cuenta (podrás crearla luego en Amigos)
        </button>
      )}

      {onOpenLiveDuel && (
        <button
          type="button"
          onClick={onOpenLiveDuel}
          className="w-full py-3 rounded-2xl bg-neutral-900 border border-neutral-800 text-neutral-300 text-xs font-bold flex items-center justify-center gap-2"
        >
          <Swords className="w-4 h-4 text-amber-400" />
          Duelo en vivo con código (sin cuenta)
        </button>
      )}
    </div>
  );
};
