import { useCallback, useEffect, useRef, useState } from 'react';
import { haptics } from './haptics';

/**
 * Mantener pulsado y arrastrar para reordenar una lista vertical.
 *  - Pulsación larga (350 ms) sin moverse: se "coge" el elemento (vibra).
 *  - Mientras se arrastra, los demás se apartan para dejar hueco.
 *  - Al soltar se llama a onReorder(desde, hasta).
 * Si el dedo se mueve antes de tiempo, es un scroll normal y no pasa nada.
 */
export function useDragReorder(count: number, onReorder: (from: number, to: number) => void, opts: { delay?: number } = {}) {
  const delay = opts.delay ?? 350;
  const [drag, setDrag] = useState<{ from: number; to: number; dy: number } | null>(null);
  const els = useRef<(HTMLElement | null)[]>([]);
  const rects = useRef<DOMRect[]>([]);
  const timer = useRef<number | null>(null);
  const start = useRef<{ y: number; x: number; index: number; pointerId: number } | null>(null);
  const justDragged = useRef(false);
  const dragRef = useRef(drag);
  dragRef.current = drag;

  const cancelTimer = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };

  // Mientras se arrastra, bloquea el scroll de la página en móviles
  useEffect(() => {
    if (!drag) return;
    const block = (e: TouchEvent) => e.preventDefault();
    document.addEventListener('touchmove', block, { passive: false });
    return () => document.removeEventListener('touchmove', block);
  }, [!!drag]); // eslint-disable-line react-hooks/exhaustive-deps

  const onPointerMove = useCallback((e: PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const d = dragRef.current;
    if (!d) {
      if (Math.abs(e.clientY - s.y) > 8 || Math.abs(e.clientX - s.x) > 8) {
        cancelTimer();
        start.current = null;
      }
      return;
    }
    const dy = e.clientY - s.y;
    const r = rects.current;
    const center = r[d.from].top + r[d.from].height / 2 + dy;
    let to = d.from;
    for (let i = 0; i < r.length; i++) {
      const mid = r[i].top + r[i].height / 2;
      if (i < d.from && center < mid) {
        to = i;
        break;
      }
      if (i > d.from && center > mid) to = i;
    }
    setDrag({ from: d.from, to, dy });
  }, []);

  const finish = useCallback(() => {
    cancelTimer();
    const d = dragRef.current;
    start.current = null;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', finish);
    window.removeEventListener('pointercancel', finish);
    if (d) {
      justDragged.current = true;
      window.setTimeout(() => (justDragged.current = false), 50);
      setDrag(null);
      if (d.to !== d.from) {
        haptics.tap();
        onReorder(d.from, d.to);
      }
    }
  }, [onPointerMove, onReorder]);

  const bind = (index: number) => ({
    ref: (el: HTMLElement | null) => {
      els.current[index] = el;
    },
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0 || count < 2) return;
      start.current = { y: e.clientY, x: e.clientX, index, pointerId: e.pointerId };
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
      cancelTimer();
      timer.current = window.setTimeout(() => {
        if (!start.current) return;
        rects.current = els.current.slice(0, count).map((el) => el?.getBoundingClientRect() ?? new DOMRect());
        haptics.grab();
        setDrag({ from: index, to: index, dy: 0 });
      }, delay);
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    /** Evita que el "click" de soltar abra el elemento */
    onClickCapture: (e: React.MouseEvent) => {
      if (justDragged.current) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    style: styleFor(index),
    'data-dragging': drag?.from === index ? 'true' : undefined,
  });

  function styleFor(index: number): React.CSSProperties {
    if (!drag) return { touchAction: 'pan-y', userSelect: 'none', WebkitUserSelect: 'none' };
    const r = rects.current;
    const h = r[drag.from] ? r[drag.from].height + gapOf(drag.from) : 0;
    if (index === drag.from) {
      return {
        transform: `translateY(${drag.dy}px) scale(1.02)`,
        zIndex: 30,
        position: 'relative',
        boxShadow: '0 16px 32px rgba(0,0,0,0.6)',
        transition: 'box-shadow 0.15s',
        touchAction: 'none',
        userSelect: 'none',
      };
    }
    let shift = 0;
    if (drag.from < drag.to && index > drag.from && index <= drag.to) shift = -h;
    if (drag.from > drag.to && index < drag.from && index >= drag.to) shift = h;
    return { transform: `translateY(${shift}px)`, transition: 'transform 0.18s ease', userSelect: 'none' };
  }

  function gapOf(i: number) {
    const r = rects.current;
    if (r[i + 1]) return Math.max(0, r[i + 1].top - r[i].bottom);
    if (r[i - 1]) return Math.max(0, r[i].top - r[i - 1].bottom);
    return 0;
  }

  return { bind, dragging: drag !== null, dragIndex: drag?.from ?? null };
}

/** Mueve un elemento de una posición a otra */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [it] = next.splice(from, 1);
  next.splice(to, 0, it);
  return next;
}
