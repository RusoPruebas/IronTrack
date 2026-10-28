import React, { useState } from 'react';
import { X, Download, Upload, RotateCcw, Check, AlertCircle, ShieldCheck } from 'lucide-react';
import { storage } from '../../utils/storage';
import { Capacitor } from '@capacitor/core';
import { saveTextFile } from '../../utils/widgetBridge';

interface BackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDataChanged: () => void;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  isOpen,
  onClose,
  onDataChanged,
}) => {
  const [importStatus, setImportStatus] = useState<string | null>(null);

  if (!isOpen) return null;

  const isNative = Capacitor.isNativePlatform();

  const handleExport = async (mode: 'downloads' | 'share' = 'downloads') => {
    const dataStr = storage.exportAllData();
    const fileName = `irontrack-backup-${new Date().toISOString().split('T')[0]}.json`;

    // En el APK no se puede descargar como en una web: lo guarda el código nativo de la app
    if (isNative) {
      try {
        const res = await saveTextFile(fileName, dataStr, mode);
        if (res.saved === 'downloads') setImportStatus(`Guardado con éxito en Descargas: ${res.name}`);
      } catch (err) {
        const msg = String((err as Error)?.message || err);
        setImportStatus(
          /not implemented|not available|saveFile/i.test(msg)
            ? 'Error: falta actualizar el código de los widgets (ejecuta otra vez instalar-widget.py). Mientras, usa la copia en la nube.'
            : `Error: ${msg}`
        );
      }
      return;
    }

    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const success = storage.importAllData(content);
      if (success) {
        setImportStatus('¡Datos importados con éxito!');
        onDataChanged();
        setTimeout(() => {
          setImportStatus(null);
          onClose();
        }, 1200);
      } else {
        setImportStatus('Error: El archivo no tiene un formato válido.');
      }
    };
    reader.readAsText(file);
  };

  const handleReset = () => {
    if (confirm('¿Restablecer datos predeterminados? Se restaurarán las rutinas y ejercicios iniciales.')) {
      storage.resetToDefault();
      onDataChanged();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-amber-400/10 text-amber-400 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">Copia de Seguridad</h2>
              <p className="text-xs text-neutral-400">Exporta e importa tus datos en formato JSON</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status message */}
        {importStatus && (
          <div
            className={`p-3 rounded-2xl text-xs font-semibold flex items-center gap-2 ${
              importStatus.includes('éxito')
                ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/30'
                : 'bg-rose-950/60 text-rose-300 border border-rose-500/30'
            }`}
          >
            {importStatus.includes('éxito') ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{importStatus}</span>
          </div>
        )}

        {/* Options */}
        <div className="space-y-3 pt-1">
          {/* Export */}
          <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-white">Exportar Todos mis Datos</h3>
              <p className="text-[11px] text-neutral-400">Descarga un archivo JSON con tus rutinas y récords.</p>
            </div>
            <div className="flex flex-col gap-1.5 shrink-0">
              <button
                onClick={() => handleExport('downloads')}
                className="px-3.5 py-2 bg-neutral-800 hover:bg-amber-400 hover:text-neutral-950 text-neutral-200 text-xs font-bold rounded-xl transition flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isNative ? 'A Descargas' : 'Descargar'}</span>
              </button>
              {isNative && (
                <button
                  onClick={() => handleExport('share')}
                  className="px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-bold rounded-xl transition flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Compartir</span>
                </button>
              )}
            </div>
          </div>

          {/* Import */}
          <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-white">Restaurar Copia de Seguridad</h3>
              <p className="text-[11px] text-neutral-400">Carga un archivo JSON exportado previamente.</p>
            </div>
            <label className="px-3.5 py-2 bg-neutral-800 hover:bg-amber-400 hover:text-neutral-950 text-neutral-200 text-xs font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" />
              <span>Importar</span>
              <input type="file" accept=".json" onChange={handleImportFile} className="hidden" />
            </label>
          </div>

          {/* Reset */}
          <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-rose-400">Empezar de 0 (Limpiar todo)</h3>
              <p className="text-[11px] text-neutral-400">Borra entrenamientos y récords, dejando todo a 0 limpio.</p>
            </div>
            <button
              onClick={handleReset}
              className="px-3 py-2 bg-rose-500/10 hover:bg-rose-500 hover:text-white text-rose-400 text-xs font-semibold rounded-xl transition flex items-center gap-1.5 shrink-0 border border-rose-500/20"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpiar todo</span>
            </button>
          </div>
        </div>

        <div className="pt-2 text-center text-[11px] text-neutral-500">
          Tus datos se guardan 100% en tu dispositivo. Nadie rastrea tu entrenamiento.
        </div>
      </div>
    </div>
  );
};
