// =====================================================================
//  FRASES DEL RECORDATORIO DIARIO
// =====================================================================
//  Cada día sale una al azar, y no se repite ninguna hasta que hayan
//  salido todas.
//
//  Para añadir una frase, copia un bloque entero (de { a }, con la coma
//  del final) y cambia los textos:
//    - title: la línea en negrita de la notificación (corta).
//    - body:  el texto de debajo.
//
//  Si dentro del texto quieres poner un apóstrofo ('), escríbelo así: \'
// =====================================================================

export interface NotificationPhrase {
  title: string;
  body: string;
}

export const NOTIFICATION_PHRASES: NotificationPhrase[] = [
  {
    title: '⚡ ¿Hoy fallas? ¡Eso no puede ser!',
    body: 'El press de banca y las sentadillas no se van a levantar solos. ¡Levántate del sofá y a entrenar! 😤',
  },
  {
    title: '🔥 ¿Excusa número 47 o entreno?',
    body: 'La pereza quema exactamente 0 calorías. Ponte las zapatillas y a reventar los hierros.',
  },
  {
    title: '💪 Tus gemelos no crecen con reels',
    body: 'Alguien más ocupado y cansado que tú está machacándose en el gimnasio ahora mismo. ¿Tú qué?',
  },
  {
    title: '🚨 Alerta de hierro: Día sin registrar',
    body: 'El descanso se gana entrenando duro, no saltándoselo. ¡Aún estás a tiempo de cumplir!',
  },
  {
    title: '🏆 El dolor de hoy es la gloria de mañana',
    body: 'No dejes que tu versión vaga gane la batalla hoy. ¡Demuestra quién manda en el gym!',
  },
  {
    title: '👋 ¡Ey Atleta! Momento de entrenar',
    body: 'Todavía estás a tiempo de meter una gran sesión hoy. 45 minutos es solo el 3% de tu día 💪',
  },
  {
    title: '✨ La mejor sesión es la que cuesta empezar',
    body: 'Una vez toques la barra te alegrarás de haber ido. ¡Vamos a por ello!',
  },
  {
    title: '🎯 Paso a paso hacia tus objetivos',
    body: 'Cada entrenamiento suma. Tu cuerpo te agradecerá la sesión de hoy.',
  },
  {
    title: '🔋 Recarga energía con una buena rutina',
    body: 'El entrenamiento es la mejor forma de despejar la mente. ¡A disfrutar del entreno!',
  },
  {
    title: '🔥 ¡Protege tu racha de entrenamientos!',
    body: 'Llevas un ritmo brutal. No rompas la cadena hoy y mantén viva tu constancia.',
  },
  {
    title: '📈 La disciplina vence al talento',
    body: 'Los resultados se construyen en los días que no apetece ir. ¡A cumplir hoy!',
  },
  {
    title: '🛡️ ¡Sube de Rango en IronTrack!',
    body: 'Estás más cerca de tu próximo récord. Registra tu sesión de hoy y consolida tu nivel.',
  },
];

// =====================================================================
//  FRASES DE LA MANCUERNA
// =====================================================================
//  Salen a partir del jueves si esa semana aún no has entrenado.
//  {weeks} se cambia por las semanas de racha que llevas.
// =====================================================================

export const MASCOT_PHRASES: NotificationPhrase[] = [
  { title: '👀 Tu mancuerna se está preocupando', body: 'Llevas {weeks} semanas seguidas y esta semana aún no has entrenado. ¡No la dejes tirada!' },
  { title: '😟 Tu mancuerna te echa de menos', body: '{weeks} semanas de racha en juego. Un entreno esta semana y sigue creciendo.' },
  { title: '🏋️ Tu mancuerna mira el calendario', body: 'Queda poco para el domingo y aún no has ido. Tus {weeks} semanas dependen de ti.' },
  { title: '💤 Tu mancuerna empieza a bostezar', body: 'Si no entrenas esta semana se queda dormida y pierde fases. ¡Despiértala!' },
];
