<div align="center">

<img src="public/icon.svg" width="96" alt="IronTrack" />

# IronTrack Pro

**App de gimnasio 100 % gratis para apuntar tus entrenos, progresar y picarte con tus amigos.**

Sin anuncios, sin suscripciones y con tus datos en tu móvil.

![Versión](https://img.shields.io/badge/versión-2.4-F5A524?style=flat-square)
![Android](https://img.shields.io/badge/Android-APK-3DDC84?style=flat-square&logo=android&logoColor=white)
![Web](https://img.shields.io/badge/iPhone%20y%20PC-web-0B0B0C?style=flat-square&logo=safari&logoColor=white)

[Descargar APK](https://rwxaeutxynbbtdgxtmur.supabase.co/storage/v1/object/public/apk/irontrack.apk) · [Abrir la web](https://iron-track-puce.vercel.app)

</div>

<p align="center">
  <img src="docs/capturas/rutinas.png" width="19%" alt="Rutinas con Hoy toca y la mancuerna de racha" />
  <img src="docs/capturas/entreno.png" width="19%" alt="Entreno en curso con sobrecarga progresiva" />
  <img src="docs/capturas/cuerpo.png" width="19%" alt="Mapa muscular de la semana" />
  <img src="docs/capturas/progreso.png" width="19%" alt="Evolución por ejercicio" />
  <img src="docs/capturas/mas.png" width="19%" alt="Perfil y ajustes" />
</p>

---

## Qué hace

**Entrenar**
- Unos 200 ejercicios con músculos principales y secundarios, y rutinas de ejemplo (PPL, Torso/Pierna, Arnold…) para empezar.
- Rutinas propias con carpetas, rango de repeticiones, descanso, superseries y notas.
- "Hoy toca" y **Tu semana**: asigna rutinas a días o deja que rote sola.
- Entreno en vivo: series de calentamiento, normales, al fallo y drop sets, con RIR, el peso y las repeticiones de la última vez, temporizador de descanso con vibración y sonido.
- **Sobrecarga progresiva**: mira tus últimas sesiones y te dice cuándo subir, mantener, bajar o hacer una semana de descarga.
- Herramientas: calculadora de discos y de 1RM, y poleas del gimnasio guardadas por separado.

**Progresar**
- **Mapa muscular**: el cuerpo por delante y por detrás con las series de la semana, la media de 4 semanas o todo el historial, y la lista de lo que te falta.
- Evolución por ejercicio (1RM estimado, peso máximo, volumen), volumen semanal, calendario de constancia y récords.
- Niveles, logros y rangos por ejercicio según tu peso corporal.
- **Mancuerna de racha**: una mascota que crece con las semanas seguidas que entrenas (6 fases) y se preocupa si a mitad de semana no has ido.
- **Resumen del mes y del año** tipo Wrapped, con imagen para compartir.
- **Compartir para revisar**: exporta tus rutinas y pesos en un texto listo para pasárselo a una IA o a un entrenador.

**Con amigos**
- Cuenta con usuario y contraseña, solicitudes de amistad, actividad de tus amigos con reacciones y comentarios.
- Clasificaciones, perfil de cada amigo con sus récords y rutinas (que puedes copiar).
- **Duelo en vivo**: dos personas en la misma sala, serie a serie.
- Vídeos de técnica compartidos por el grupo.

**Tus datos**
- Todo se guarda en el móvil y funciona sin conexión.
- **Sincronización entre móviles**: con tu cuenta, los entrenos y rutinas se juntan en todos tus dispositivos sin perder nada.
- Exportar e importar una copia en un archivo.

**Solo en Android**
- 7 widgets: Hoy toca, Racha con la mancuerna, Músculos de la semana, Calendario del mes, Descanso (cuenta atrás sin abrir la app), Último entreno y Empezar.
- Recordatorio diario con una frase distinta cada día, aviso cuando acaba el descanso y aviso de nueva versión.

## Instalarla

| | |
|---|---|
| **Android** | Descarga el [APK](https://rwxaeutxynbbtdgxtmur.supabase.co/storage/v1/object/public/apk/irontrack.apk) e instálalo (permite "instalar apps desconocidas" si te lo pide). Cuando haya versión nueva, la app te avisa. |
| **iPhone** | Abre la [web](https://iron-track-puce.vercel.app) en Safari → Compartir → **Añadir a pantalla de inicio**. Funciona como una app, pero sin widgets (Apple no lo permite fuera de la App Store). |
| **Ordenador** | Abre la [web](https://iron-track-puce.vercel.app) en cualquier navegador. |

---

## Parte técnica

### Tecnologías

- **React 19 + TypeScript**, empaquetado con **Vite**.
- **Tailwind CSS 4** (la paleta está redefinida en `src/index.css`).
- **Capacitor 8** para el APK de Android, con un complemento nativo propio en Java para los widgets, las barras del sistema y guardar archivos.
- **Supabase** (Postgres) para cuentas, amigos, duelos, vídeos y la copia en la nube.
- PWA desplegada en **Vercel** desde la rama `main`.

### Arrancarla en local

Necesitas Node.js 20.19 o superior.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # genera dist/
npm run lint     # comprobación de tipos
```

La conexión a Supabase ya viene configurada con la clave pública (publishable). Para usar otro proyecto, crea un `.env.local` con:

```
VITE_SUPABASE_URL=https://<tu-proyecto>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<tu clave publishable>
```

### Estructura

```
src/
  App.tsx                 Pantallas principales y navegación
  components/             Una carpeta por sección (Routines, LiveWorkout, Analytics, Friends, Competition…)
  data/                   Ejercicios, rutinas de ejemplo y frases de las notificaciones
  utils/
    storage.ts            Datos locales (localStorage), copia y borrados
    cloudSync.ts          Unión de datos entre móviles
    friendsApi.ts         Cuentas, amigos y sincronización con Supabase
    progression.ts        Sobrecarga progresiva
    schedule.ts           Tu semana (qué rutina toca cada día)
    wrapped.ts            Resumen del mes y del año
    routineShare.ts       Compartir rutinas (código, enlace y QR)
    alternatives.ts       Ejercicios alternativos
    stats.ts              Estadísticas y carga por músculo
    mascot.ts             Lógica de la mancuerna de racha
    reviewExport.ts       Texto de "Compartir para revisar"
    widgetBridge.ts       Datos e imágenes que se mandan a los widgets
  version.ts              Versión de la app (para el aviso de actualización)
android-widget/           Código nativo de los widgets y script para instalarlos en el proyecto Android
supabase/                 SQL de referencia del esquema (ya aplicado en el proyecto)
brand/                    Icono y logo en SVG
```

### Cómo funcionan los datos

- **Local primero**: todo vive en `localStorage`. La app funciona igual sin cuenta y sin conexión.
- **Cuentas**: no usan Supabase Auth. Las tablas tienen RLS activado sin políticas y la app solo entra mediante funciones RPC que comprueban un token de sesión (ver `supabase/friends_schema.sql`).
- **Sincronización**: cada móvil sube una copia completa en JSON. Al sincronizar se une con la de la nube:
  - entrenos: unión por id;
  - rutinas y perfil: gana la edición más reciente (`updatedAt`);
  - borrados: se recuerdan con marcas (`irontrack_deleted`) para que no reaparezcan;
  - récords: se recalculan con el historial unido.

### Generar el APK

El proyecto de Capacitor (`android/`, `capacitor.config.json`) no está en este repositorio; se genera aparte con `npx cap add android` usando `dist/` como `webDir`. Con ese proyecto ya creado:

```bash
npm run build                                  # y copia dist/ a la carpeta web del proyecto Capacitor
python3 android-widget/instalar-widget.py      # solo la primera vez o si cambian los widgets
npx cap sync android
cd android && ./gradlew assembleDebug          # usa "clean assembleDebug" si sale el APK anterior
```

El script `instalar-widget.py` copia el código Java junto a `MainActivity`, los diseños a `res/`, registra los widgets en `AndroidManifest.xml` y añade el permiso de vibración. Se puede ejecutar varias veces.

El APK queda en `android/app/build/outputs/apk/debug/app-debug.apk`.

### Publicar una versión nueva

1. Sube `APP_VERSION_CODE` y `APP_VERSION_NAME` en `src/version.ts`.
2. `git push` a `main` → Vercel actualiza la web.
3. Genera el APK y súbelo al bucket público `apk` de Supabase como `irontrack.apk`.
4. Añade una fila en la tabla `app_releases` (`version_code`, `version_name`, `notes`). Quien tenga una versión anterior verá el aviso para actualizar.

---

## Novedades

**2.4**
- **Gimnasios:** máquinas y poleas guardan sus pesos en cada gimnasio; barra y mancuernas valen en todos.
- Progreso y detalle de ejercicio separados por polea o gimnasio.
- **Compartir rutina** con código, enlace o QR, sin necesidad de ser amigos.
- **Resumen del año especial:** mejor mes y semana, horas, evolución de tus básicos, "levantas más que el X %" y tu título del año.
- **Peso corporal y medidas** con gráfica.
- **Cambiar por otro** si la máquina está ocupada y **calentamiento sugerido**.

**2.3**
- **Tu semana:** asigna cada rutina a un día. Los días de descanso no hay aviso y "Hoy toca" (también en el widget) sigue tu calendario.
- **Resumen del mes y del año** en historias, con imagen para compartir.
- **Sobrecarga más lista:** detecta estancamientos (descarga), fallos seguidos, vueltas tras un parón y caídas entre series, con los saltos de peso de tu gimnasio.
- **Tipos de serie en la rutina:** calentamiento, drop set o al fallo ya preparados al empezar, con el peso calculado solo.
- **Notas:** se ven en el Historial, sale la nota de la última vez y se pueden fijar en la rutina.
- La mancuerna avisa si a partir del jueves aún no has entrenado.

**2.2**
- Sincronización entre móviles.
- Mapa muscular semanal con lo que te falta.
- Mancuerna de racha con 6 fases.
- Compartir para revisar (IA o entrenador).
- Duelo con diseño nuevo.
- 3 widgets nuevos (Músculos, Calendario y Descanso) y rediseño del resto.
- Barras del sistema en negro y sin barra de desplazamiento.

**2.1**
- Diseño nuevo: "Hoy toca", deslizar series, menú de ejercicio, barra de descanso, amigos con podio y foto de perfil.

**2.0**
- 200 ejercicios, reacciones y comentarios, copiar rutinas de amigos, superseries y drop sets, RIR, vídeos compartidos y aviso de versión.
