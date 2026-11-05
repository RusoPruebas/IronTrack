import React, { useRef, useState } from 'react';
import { haptics } from '../../utils/haptics';

interface SwipeRowProps {
  children: React.ReactNode;
  /** Deslizar a la izquierda */
  onSwipeLeft?: () => void;
  /** Deslizar a la derecha */
  onSwipeRight?: () => void;
  leftLabel?: string;
  rightLabel?: string;
  className?: string;
}

const THRESHOLD = 84;

/**
 * Fila que se desliza con el dedo: a la izquierda borra, a la derecha copia.
 * Solo se activa con un gesto claramente horizontal, así no molesta al hacer scroll
 * ni al escribir en los campos.
 */
export const SwipeRow: React.FC<SwipeRowProps> = ({
  children,
  onSwipeLeft,
  onSwipeRight,
  leftLabel = 'Borrar',
  rightLabel = 'Copiar',
  className = '',
}) => {
  const [dx, setDx] = useState(0);
  const [anim, setAnim] = useState(false);
  const start = useRef<{ x: number; y: number; id: number; horizontal: boolean | null } | null>(null);
  const passed = useRef(false);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, horizontal: null };
    passed.current = false;
    setAnim(false);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const mx = e.clientX - s.x;
    const my = e.clientY - s.y;
    if (s.horizontal === null) {
      if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
      s.horizontal = Math.abs(mx) > Math.abs(my) * 1.4;
      if (!s.horizontal) {
        start.current = null;
        return;
      }
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    }
    let v = mx;
    if (v < 0 && !onSwipeLeft) v = 0;
    if (v > 0 && !onSwipeRight) v = 0;
    v = Math.max(-140, Math.min(140, v));
    const over = Math.abs(v) >= THRESHOLD;
    if (over !== passed.current) {
      passed.current = over;
      if (over) haptics.tap();
    }
    setDx(v);
  };

  const end = () => {
    const s = start.current;
    start.current = null;
    if (!s || !s.horizontal) return;
    setAnim(true);
    if (dx <= -THRESHOLD && onSwipeLeft) onSwipeLeft();
    else if (dx >= THRESHOLD && onSwipeRight) onSwipeRight();
    setDx(0);
  };

  const showLeft = dx < 0;
  return (
    <div className={`relative overflow-hidden rounded-xl ${className}`}>
      {dx !== 0 && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 flex items-center px-4 text-[13px] font-bold ${
            showLeft ? 'justify-end bg-[#3A1416] text-[#F27A73]' : 'justify-start bg-[#0F2233] text-[#8FB4FF]'
          }`}
        >
          <span style={{ opacity: Math.min(1, Math.abs(dx) / THRESHOLD) }}>{showLeft ? leftLabel : rightLabel}</span>
        </div>
      )}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={end}
        onPointerCancel={end}
        style={{
          transform: dx ? `translateX(${dx}px)` : undefined,
          transition: anim ? 'transform 0.2s ease' : undefined,
          touchAction: 'pan-y',
        }}
        className="relative bg-neutral-900"
      >
        {children}
      </div>
    </div>
  );
};
