import React, { useEffect, useRef, useState } from 'react';

interface NumericInputProps {
  value: number | undefined;
  onChange: (value: number) => void;
  /** Permite decimales (acepta coma o punto: 62,5 / 62.5) */
  decimal?: boolean;
  min?: number;
  max?: number;
  /** Valor que se aplica si el campo se deja vacío al salir */
  fallback?: number;
  /** Mostrar vacío (con placeholder) cuando el valor es 0 */
  emptyWhenZero?: boolean;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

const format = (v: number | undefined, emptyWhenZero?: boolean) => {
  if (v === undefined || Number.isNaN(v)) return '';
  if (emptyWhenZero && v === 0) return '';
  return String(v).replace('.', ',');
};

const parse = (text: string): number | null => {
  const normalized = text.replace(',', '.').trim();
  if (normalized === '' || normalized === '.' || normalized === '-') return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
};

/**
 * Campo numérico que deja borrar y escribir libremente.
 * Mientras escribes guarda el texto tal cual; el valor se valida al salir del campo.
 */
export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChange,
  decimal = false,
  min,
  max,
  fallback,
  emptyWhenZero,
  placeholder,
  className,
  ariaLabel,
}) => {
  const [text, setText] = useState(() => format(value, emptyWhenZero));
  const focused = useRef(false);

  // Si el valor cambia desde fuera (p. ej. tocar "anterior") y no estamos escribiendo, lo reflejamos
  useEffect(() => {
    if (!focused.current) setText(format(value, emptyWhenZero));
  }, [value, emptyWhenZero]);

  const clamp = (n: number) => {
    let r = n;
    if (min !== undefined) r = Math.max(min, r);
    if (max !== undefined) r = Math.min(max, r);
    return decimal ? Math.round(r * 100) / 100 : Math.round(r);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const allowed = decimal ? /^\d*([.,]\d{0,2})?$/ : /^\d*$/;
    if (!allowed.test(raw)) return;
    setText(raw);
    const n = parse(raw);
    // Actualizamos en vivo solo si el número ya es válido dentro de los límites
    if (n !== null && (min === undefined || n >= min) && (max === undefined || n <= max)) {
      onChange(decimal ? n : Math.round(n));
    }
  };

  const handleBlur = () => {
    focused.current = false;
    const n = parse(text);
    let final: number;
    if (n === null) {
      final = fallback ?? (emptyWhenZero ? 0 : value ?? 0);
    } else {
      final = clamp(n);
    }
    onChange(final);
    setText(format(final, emptyWhenZero));
  };

  return (
    <input
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      autoComplete="off"
      aria-label={ariaLabel}
      value={text}
      placeholder={placeholder}
      onFocus={(e) => {
        focused.current = true;
        e.target.select();
      }}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
    />
  );
};
