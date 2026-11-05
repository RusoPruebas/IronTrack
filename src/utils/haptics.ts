/** Vibración suave (funciona en Android; en iPhone simplemente no hace nada) */
const can = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

export const haptics = {
  /** Toque ligero: marcar una serie, elegir una opción */
  tap() {
    if (can()) navigator.vibrate(12);
  },
  /** Algo importante ha salido bien: récord, entreno guardado */
  success() {
    if (can()) navigator.vibrate([18, 60, 28]);
  },
  /** Fin del descanso */
  alert() {
    if (can()) navigator.vibrate([80, 80, 80]);
  },
  /** Coger un elemento para arrastrarlo */
  grab() {
    if (can()) navigator.vibrate(20);
  },
};
