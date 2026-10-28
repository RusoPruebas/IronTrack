import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { supabase } from '../utils/supabaseClient';
import { APP_VERSION_CODE } from '../version';

interface Release {
  version_code: number;
  version_name: string;
  notes: string;
  apk_url: string;
}

const DISMISS_KEY = 'irontrack_update_dismissed';

/** En el APK: avisa si hay una versión más nueva subida a Supabase (la web se actualiza sola) */
export const UpdateBanner: React.FC = () => {
  const [release, setRelease] = useState<Release | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const check = async () => {
      try {
        const { data, error } = await supabase.rpc('latest_release');
        if (error || !data) return;
        const r = data as Release;
        const dismissed = Number(localStorage.getItem(DISMISS_KEY) || 0);
        if (r.version_code > APP_VERSION_CODE && r.version_code > dismissed) setRelease(r);
      } catch {
        /* sin conexión */
      }
    };
    check();
    const onVisible = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  if (!release) return null;

  return (
    <div className="sticky top-14 z-20 px-3 pt-2">
      <div className="max-w-5xl mx-auto p-3 bg-sky-950/95 border border-sky-400/50 rounded-2xl shadow-xl space-y-2">
        <div className="flex items-start gap-2.5">
          <Download className="w-5 h-5 text-sky-300 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-white">Nueva versión {release.version_name} disponible</p>
            {release.notes && <p className="text-[11px] text-sky-100/80 mt-0.5">{release.notes}</p>}
          </div>
          <button
            onClick={() => {
              localStorage.setItem(DISMISS_KEY, String(release.version_code));
              setRelease(null);
            }}
            className="p-1 text-sky-200/70"
            aria-label="Ahora no"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <a
          href={release.apk_url}
          target="_blank"
          rel="noreferrer"
          className="w-full py-2.5 rounded-xl bg-sky-400 text-neutral-950 text-xs font-black flex items-center justify-center gap-1.5"
        >
          <Download className="w-4 h-4" /> Descargar e instalar
        </a>
        <p className="text-[10px] text-sky-100/60 text-center">
          Se instala encima: no pierdes nada. Si Android lo pide, permite instalar desde el navegador.
        </p>
      </div>
    </div>
  );
};
