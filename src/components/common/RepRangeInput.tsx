import React, { useEffect, useRef, useState } from 'react';
import { formatRepRange, parseRepRange } from '../../utils/progression';

interface RepRangeInputProps {
  min?: number;
  max?: number;
  onChange: (range: { min: number; max: number }) => void;
  className?: string;
}

/** Campo de repeticiones que acepta un número ("10") o un rango ("8-12"). */
export const RepRangeInput: React.FC<RepRangeInputProps> = ({ min, max, onChange, className }) => {
  const [text, setText] = useState(() => formatRepRange(min, max));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(formatRepRange(min, max));
  }, [min, max]);

  const commit = () => {
    focused.current = false;
    const parsed = parseRepRange(text);
    if (parsed) {
      onChange(parsed);
      setText(formatRepRange(parsed.min, parsed.max));
    } else {
      setText(formatRepRange(min, max) || '10');
      if (!min && !max) onChange({ min: 10, max: 10 });
    }
  };

  return (
    <input
      type="text"
      inputMode="text"
      autoComplete="off"
      value={text}
      placeholder="8-12"
      aria-label="Repeticiones objetivo (número o rango, ej. 8-12)"
      onFocus={(e) => {
        focused.current = true;
        e.target.select();
      }}
      onChange={(e) => {
        if (/^[\d\s\-–a]*$/.test(e.target.value)) setText(e.target.value);
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          (e.target as HTMLInputElement).blur();
        }
      }}
      className={className}
    />
  );
};
