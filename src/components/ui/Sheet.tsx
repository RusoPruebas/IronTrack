import React, { useEffect } from 'react';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  /** Etiqueta para lectores de pantalla si no hay título */
  label?: string;
}

/** Hoja que sube desde abajo (menús, opciones de serie, elegir polea…) */
export const Sheet: React.FC<SheetProps> = ({ open, onClose, title, subtitle, children, label }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center" role="presentation">
      <button aria-label="Cerrar" className="absolute inset-0 bg-black/70" onClick={onClose} />
      <section
        role="dialog"
        aria-label={typeof title === 'string' ? title : label}
        className="animate-sheet relative w-full max-w-lg max-h-[88vh] overflow-y-auto bg-neutral-900 rounded-t-[28px] px-5 pt-2.5 space-y-4"
        style={{ paddingBottom: 'calc(1.75rem + env(safe-area-inset-bottom))' }}
      >
        <span aria-hidden="true" className="block mx-auto w-10 h-[5px] rounded-full bg-neutral-600" />
        {(title || subtitle) && (
          <div className="space-y-0.5">
            {title && <h2 className="text-lg font-bold text-white leading-tight">{title}</h2>}
            {subtitle && <p className="text-[13px] text-neutral-400">{subtitle}</p>}
          </div>
        )}
        {children}
      </section>
    </div>
  );
};

/** Grupo de filas tipo lista (fondo gris, separadores finos) */
export const ListGroup: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <div className={`bg-neutral-900 rounded-2xl divide-y divide-neutral-800 overflow-hidden ${className}`}>{children}</div>
);

/** Fila de menú dentro de un ListGroup */
export const MenuRow: React.FC<{
  icon?: React.ReactNode;
  label: React.ReactNode;
  value?: React.ReactNode;
  onClick?: () => void;
  danger?: boolean;
  chevron?: boolean;
}> = ({ icon, label, value, onClick, danger, chevron }) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full flex items-center gap-3.5 px-4 py-3.5 text-left text-[15px] active:bg-neutral-800/60 transition-colors ${
      danger ? 'text-[#F27A73]' : 'text-neutral-100'
    }`}
  >
    {icon && <span className={`shrink-0 ${danger ? '' : 'text-neutral-400'}`}>{icon}</span>}
    <span className="flex-1 min-w-0">{label}</span>
    {value !== undefined && <span className="text-[13px] text-neutral-500 shrink-0">{value}</span>}
    {chevron && (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8B8B93" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 6l6 6-6 6" />
      </svg>
    )}
  </button>
);

/** Pantalla vacía: icono, frase corta y un botón */
export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  text?: string;
  action?: { label: string; onClick: () => void };
}> = ({ icon, title, text, action }) => (
  <div className="flex flex-col items-center text-center gap-3 px-6 py-10 bg-neutral-900 rounded-2xl">
    <span className="w-12 h-12 rounded-2xl bg-neutral-800 text-neutral-400 flex items-center justify-center">{icon}</span>
    <div className="space-y-1">
      <p className="text-[15px] font-semibold text-white">{title}</p>
      {text && <p className="text-[13px] leading-5 text-neutral-400">{text}</p>}
    </div>
    {action && (
      <button
        onClick={action.onClick}
        className="mt-1 h-11 px-5 rounded-xl bg-amber-400 text-neutral-950 text-sm font-bold"
      >
        {action.label}
      </button>
    )}
  </div>
);

/** Filas grises mientras carga */
export const SkeletonRows: React.FC<{ rows?: number; tall?: boolean }> = ({ rows = 3, tall }) => (
  <div className="space-y-2" aria-hidden="true">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className={`skeleton ${tall ? 'h-40' : 'h-16'}`} />
    ))}
  </div>
);

/** Selector segmentado (pestañas internas) */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { id: T; label: React.ReactNode; badge?: number }[];
  label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="grid p-[3px] bg-neutral-900 rounded-xl"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={o.id}
          role="tab"
          aria-selected={value === o.id}
          onClick={() => onChange(o.id)}
          className={`h-9 rounded-[9px] text-[13px] flex items-center justify-center gap-1.5 transition-colors ${
            value === o.id ? 'bg-neutral-700 text-white font-semibold' : 'text-neutral-400'
          }`}
        >
          {o.label}
          {!!o.badge && (
            <span className="min-w-4 h-4 px-1 rounded-full bg-[#F25C54] text-white text-[10px] font-bold leading-4">{o.badge}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/** Pastillas de filtro con scroll horizontal */
export function Chips<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { id: T; label: string }[];
}) {
  return (
    <div className="flex gap-1.5 overflow-x-auto scrollbar-none -mx-4 px-4">
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          className={`shrink-0 h-[34px] px-3.5 rounded-[10px] text-[13px] whitespace-nowrap ${
            value === o.id ? 'bg-neutral-100 text-neutral-950 font-semibold' : 'bg-neutral-900 text-neutral-400'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
