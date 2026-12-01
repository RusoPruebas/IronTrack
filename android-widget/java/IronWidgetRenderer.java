package __PACKAGE__;

__R_IMPORT__
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.os.Build;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.Calendar;
import java.util.HashSet;
import java.util.Set;

/**
 * Dibuja los widgets de IronTrack (diseño 2.2) a partir de los datos que manda la app.
 * Todo lo que depende del día ("hoy", "esta semana", el ánimo de la mancuerna, el mes)
 * se calcula aquí, para que siga siendo correcto aunque no abras la app.
 */
public final class IronWidgetRenderer {

    public static final String PREFS = "irontrack_widget";
    public static final String KEY_DATA = "data";
    public static final String EXTRA_ACTION = "irontrack_action";
    public static final String ACTION_START = "start_today";
    /** Carpeta (dentro de los archivos de la app) con las imágenes que dibuja la app */
    public static final String IMAGE_DIR = "widget";

    private static final long DAY = 24L * 60 * 60 * 1000;
    private static final int C_BG = 0xFF0B0B0C;
    private static final int C_TEXT = 0xFFF4F4F5;
    private static final int C_MUTED = 0xFF8B8B93;
    private static final int C_ACCENT = 0xFFF5A524;
    private static final int C_ACCENT_DIM = 0xFF4A3210;
    private static final int C_CELL = 0xFF26262A;
    private static final int C_CELL_FUTURE = 0xFF18181B;

    private static final String[] MONTHS = {"ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO",
            "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"};
    private static final String[] DAYS = {"LUNES", "MARTES", "MIÉRCOLES", "JUEVES", "VIERNES", "SÁBADO", "DOMINGO"};

    private IronWidgetRenderer() {}

    private static final Class<?>[] ALL = new Class<?>[] {
            IronTrackWidgetProvider.class,
            IronStreakWidgetProvider.class,
            IronStartWidgetProvider.class,
            IronLastWidgetProvider.class,
            IronMonthWidgetProvider.class,
            IronMusclesWidgetProvider.class,
            IronRestWidgetProvider.class};

    /** Redibuja todos los widgets colocados */
    public static void refreshAll(Context context) {
        AppWidgetManager m = AppWidgetManager.getInstance(context);
        for (Class<?> cls : ALL) {
            int[] ids = m.getAppWidgetIds(new ComponentName(context, cls));
            if (ids == null) continue;
            for (int id : ids) render(context, m, id, cls);
        }
    }

    static void render(Context context, AppWidgetManager m, int id, Class<?> cls) {
        RemoteViews v;
        try {
            if (cls == IronStreakWidgetProvider.class) v = streak(context);
            else if (cls == IronStartWidgetProvider.class) v = start(context);
            else if (cls == IronLastWidgetProvider.class) v = last(context);
            else if (cls == IronMonthWidgetProvider.class) v = month(context);
            else if (cls == IronMusclesWidgetProvider.class) v = muscles(context);
            else if (cls == IronRestWidgetProvider.class) v = rest(context);
            else v = today(context);
        } catch (Exception e) {
            return; // nunca romper la pantalla de inicio
        }
        m.updateAppWidget(id, v);
    }

    // ------------------------------------------------------------------ datos

    private static JSONObject data(Context c) {
        String json = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_DATA, null);
        if (json == null) return null;
        try {
            return new JSONObject(json);
        } catch (Exception e) {
            return null;
        }
    }

    private static long now() {
        return System.currentTimeMillis();
    }

    private static boolean trainedToday(JSONObject d) {
        long last = d.optLong("lastWorkoutTime", 0);
        return last > 0 && sameDay(last, now());
    }

    private static boolean trainedThisWeek(JSONObject d) {
        return d.optLong("lastWorkoutTime", 0) >= startOfWeek(now());
    }

    private static int weeklyWorkouts(JSONObject d) {
        return d.optLong("syncedAt", 0) >= startOfWeek(now()) ? d.optInt("weeklyWorkouts", 0) : 0;
    }

    private static int weekStreak(JSONObject d) {
        long last = d.optLong("lastWorkoutTime", 0);
        if (last < startOfWeek(now()) - 7 * DAY) return 0;
        return d.optInt("weekStreak", 0);
    }

    private static boolean[] weekDays(JSONObject d) {
        boolean[] out = new boolean[7];
        JSONArray arr = d.optJSONArray("weekDays");
        boolean sameWeek = d.optLong("syncedAt", 0) >= startOfWeek(now());
        if (arr != null && sameWeek) {
            for (int i = 0; i < Math.min(7, arr.length()); i++) out[i] = arr.optBoolean(i, false);
        }
        if (trainedToday(d)) out[todayIndex()] = true;
        return out;
    }

    private static final String[] DAY_NAMES_LOWER = {"lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"};

    private static String todayKey() {
        java.util.Calendar cal = java.util.Calendar.getInstance();
        return cal.get(java.util.Calendar.YEAR) + "-" + (cal.get(java.util.Calendar.MONTH) + 1) + "-" + cal.get(java.util.Calendar.DAY_OF_MONTH);
    }

    /** "Tu semana" calculado hoy por la app (si la app no se ha abierto hoy, null) */
    private static JSONObject freshTodayPlan(JSONObject d) {
        JSONObject tp = d.optJSONObject("todayPlan");
        return tp != null && todayKey().equals(tp.optString("date", "")) ? tp : null;
    }

    /** Si hoy es día de descanso según "Tu semana": {siguiente rutina, cuándo}; si no, null */
    private static String[] restToday(JSONObject d) {
        JSONObject tp = freshTodayPlan(d);
        if (tp != null) {
            if (!"rest".equals(tp.optString("kind"))) return null;
            return new String[] {tp.optString("next", ""), tp.optString("nextWhen", "")};
        }
        JSONArray plan = d.optJSONArray("planDays");
        if (plan == null || plan.length() != 7) return null;
        int t = todayIndex();
        if (!plan.isNull(t)) return null;
        for (int k = 1; k <= 7; k++) {
            int day = (t + k) % 7;
            if (!plan.isNull(day)) {
                JSONObject r = plan.optJSONObject(day);
                String when = k == 1 ? "mañana" : "el " + DAY_NAMES_LOWER[day];
                return new String[] {r != null ? r.optString("title", "") : "", when};
            }
        }
        return new String[] {"", ""};
    }

    private static JSONObject nextRoutine(JSONObject d) {
        JSONArray plan = d.optJSONArray("planDays");
        if (plan != null && plan.length() == 7 && freshTodayPlan(d) == null) {
            // La app no se ha abierto hoy: lo que diga el plan para hoy
            int t = todayIndex();
            if (!plan.isNull(t)) return plan.optJSONObject(t);
        }
        JSONObject r = d.optJSONObject("nextRoutine");
        if (r != null) return r;
        JSONArray week = d.optJSONArray("weekRoutines");
        if (week != null && week.length() == 7) {
            int idx = todayIndex();
            return week.isNull(idx) ? null : week.optJSONObject(idx);
        }
        return d.optJSONObject("todayRoutine");
    }

    private static JSONObject active(JSONObject d) {
        JSONObject a = d.optJSONObject("active");
        if (a != null) return a;
        if (!d.isNull("activeWorkoutTitle") && !d.optString("activeWorkoutTitle", "").isEmpty()) {
            JSONObject legacy = new JSONObject();
            try {
                legacy.put("title", d.optString("activeWorkoutTitle"));
            } catch (Exception ignored) {
            }
            return legacy;
        }
        return null;
    }

    private static Bitmap image(Context c, String name) {
        File f = new File(new File(c.getFilesDir(), IMAGE_DIR), name + ".png");
        if (!f.exists()) return null;
        try {
            return BitmapFactory.decodeFile(f.getAbsolutePath());
        } catch (Exception e) {
            return null;
        }
    }

    // ------------------------------------------------------------- clics

    private static PendingIntent openApp(Context c, String action, int requestCode) {
        Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (open == null) return null;
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (action != null) open.putExtra(EXTRA_ACTION, action);
        return PendingIntent.getActivity(c, requestCode, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    // ------------------------------------------------------- 1) Hoy toca (4x2)

    static RemoteViews today(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.irontrack_widget);
        PendingIntent open = openApp(c, null, 100);
        if (open != null) v.setOnClickPendingIntent(R.id.widget_root, open);
        PendingIntent start = openApp(c, ACTION_START, 101);
        if (start != null) v.setOnClickPendingIntent(R.id.widget_start, start);

        String kicker = "HOY TOCA";
        String title = "Abre IronTrack";
        String subtitle = "";
        String[] names = {"", "", ""};
        String[] vals = {"", "", ""};
        String button = "▶ Empezar";
        boolean showButton = false;

        JSONObject d = data(c);
        if (d != null) {
            JSONObject act = active(d);
            int weekly = weeklyWorkouts(d);
            if (act != null) {
                kicker = "ENTRENO EN CURSO";
                title = act.optString("title", "Entreno");
                int done = act.optInt("doneSets", 0);
                int total = act.optInt("totalSets", 0);
                subtitle = total > 0 ? done + " de " + total + " series" : "Toca para seguir";
                String next = act.optString("next", "");
                if (!next.isEmpty()) {
                    names[0] = "Siguiente: " + next;
                }
                button = "▶ Seguir";
                showButton = true;
            } else if (trainedToday(d)) {
                kicker = "HOY · HECHO";
                JSONObject last = d.optJSONObject("lastWorkout");
                title = last != null ? last.optString("title", "Entreno") : "Entreno hecho";
                subtitle = weekly + (weekly == 1 ? " entreno" : " entrenos") + " esta semana";
                if (last != null) {
                    names[0] = "Volumen";
                    vals[0] = fmtVolume(last.optDouble("volumeKg", 0));
                    names[1] = "Series";
                    vals[1] = String.valueOf(last.optInt("sets", 0));
                }
            } else if (restToday(d) != null) {
                String[] rest = restToday(d);
                kicker = "HOY · " + DAYS[todayIndex()];
                title = "Toca descansar";
                subtitle = rest[0].isEmpty() ? "Día de descanso" : (rest[1].isEmpty() ? "" : Character.toUpperCase(rest[1].charAt(0)) + rest[1].substring(1) + ": ") + rest[0];
            } else {
                JSONObject routine = nextRoutine(d);
                if (routine != null) {
                    kicker = "HOY TOCA · " + DAYS[todayIndex()];
                    title = routine.optString("title", "Entreno");
                    int count = routine.optInt("exercisesCount", 0);
                    int minutes = routine.optInt("minutes", 0);
                    subtitle = count + (count == 1 ? " ejercicio" : " ejercicios") + (minutes > 0 ? " · ≈" + minutes + " min" : "");
                    JSONArray exercises = routine.optJSONArray("exercises");
                    if (exercises != null) {
                        for (int i = 0; i < Math.min(3, exercises.length()); i++) {
                            JSONObject ex = exercises.optJSONObject(i);
                            if (ex == null) continue;
                            names[i] = ex.optString("name", "Ejercicio");
                            String sr = ex.optInt("targetSets", 3) + " × " + ex.optInt("defaultReps", 10);
                            if (ex.has("previousWeight") && !ex.isNull("previousWeight") && ex.optDouble("previousWeight", 0) > 0) {
                                sr += " · " + fmtKg(ex.optDouble("previousWeight", 0)) + " kg";
                            }
                            vals[i] = sr;
                        }
                    }
                    showButton = true;
                } else {
                    title = "Crea tu primera rutina";
                    subtitle = "Toca para abrir la app";
                }
            }
        }

        v.setTextViewText(R.id.widget_kicker, kicker);
        v.setTextViewText(R.id.widget_title, title);
        v.setTextViewText(R.id.widget_subtitle, subtitle);
        v.setViewVisibility(R.id.widget_subtitle, subtitle.isEmpty() ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.widget_start, button);
        v.setViewVisibility(R.id.widget_start, showButton ? View.VISIBLE : View.GONE);
        int[] rows = {R.id.widget_row1, R.id.widget_row2, R.id.widget_row3};
        int[] nameIds = {R.id.widget_line1, R.id.widget_line2, R.id.widget_line3};
        int[] valIds = {R.id.widget_val1, R.id.widget_val2, R.id.widget_val3};
        for (int i = 0; i < 3; i++) {
            v.setTextViewText(nameIds[i], names[i]);
            v.setTextViewText(valIds[i], vals[i]);
            v.setViewVisibility(rows[i], names[i].isEmpty() ? View.GONE : View.VISIBLE);
        }

        boolean[] days = d != null ? weekDays(d) : new boolean[7];
        int[] dayIds = {R.id.widget_d0, R.id.widget_d1, R.id.widget_d2, R.id.widget_d3, R.id.widget_d4, R.id.widget_d5, R.id.widget_d6};
        int today = todayIndex();
        for (int i = 0; i < 7; i++) {
            if (days[i]) {
                v.setInt(dayIds[i], "setBackgroundResource", R.drawable.irontrack_day_on);
                v.setTextColor(dayIds[i], C_BG);
            } else if (i == today) {
                v.setInt(dayIds[i], "setBackgroundResource", R.drawable.irontrack_day_today);
                v.setTextColor(dayIds[i], C_TEXT);
            } else {
                v.setInt(dayIds[i], "setBackgroundResource", R.drawable.irontrack_day_off);
                v.setTextColor(dayIds[i], i > today ? 0xFF52525B : C_MUTED);
            }
        }
        return v;
    }

    // ------------------------------------------------------- 2) Racha con la mancuerna (2x2)

    static RemoteViews streak(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.irontrack_widget_streak);
        PendingIntent open = openApp(c, null, 200);
        if (open != null) v.setOnClickPendingIntent(R.id.streak_root, open);

        JSONObject d = data(c);
        int streak = d != null ? weekStreak(d) : 0;
        int weekly = d != null ? weeklyWorkouts(d) : 0;
        boolean trained = d != null && trainedThisWeek(d);
        String mood = trained ? "happy" : streak == 0 ? "sleeping" : todayIndex() >= 3 ? "worried" : "happy";
        JSONObject mascot = d != null ? d.optJSONObject("mascot") : null;

        Bitmap img = image(c, "mascot_" + mood);
        if (img != null) v.setImageViewBitmap(R.id.streak_mascot, img);
        v.setTextViewText(R.id.streak_stage, mascot != null ? mascot.optString("name", "") : "");
        v.setTextViewText(R.id.streak_value, String.valueOf(streak));
        v.setTextViewText(R.id.streak_label, streak == 1 ? "semana seguida" : "semanas seguidas");
        String week;
        if (trained) week = weekly + (weekly == 1 ? " entreno" : " entrenos") + " esta semana";
        else if (streak == 0) week = "Entrena para despertarla";
        else if (todayIndex() >= 3) week = "¡Entrena esta semana!";
        else week = "Aún no has entrenado esta semana";
        v.setTextViewText(R.id.streak_week, week);
        v.setTextColor(R.id.streak_week, !trained && streak > 0 && todayIndex() >= 3 ? 0xFFF27A73 : 0xFFD4D4D8);
        return v;
    }

    // ------------------------------------------------------- 3) Empezar (2x2)

    static RemoteViews start(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.irontrack_widget_start);
        PendingIntent start = openApp(c, ACTION_START, 300);
        if (start != null) v.setOnClickPendingIntent(R.id.start_root, start);

        String label = "EMPEZAR";
        String sub = "Toca para entrenar";
        JSONObject d = data(c);
        if (d != null) {
            JSONObject act = active(d);
            if (act != null) {
                label = "SEGUIR";
                sub = act.optString("title", "Entreno en curso");
            } else if (trainedToday(d)) {
                sub = "Hoy ya entrenaste";
            } else if (restToday(d) != null) {
                sub = "Hoy descansas";
            } else {
                JSONObject routine = nextRoutine(d);
                if (routine != null) sub = routine.optString("title", "Entreno");
            }
        }
        v.setTextViewText(R.id.start_label, label);
        v.setTextViewText(R.id.start_sub, sub);
        return v;
    }

    // ------------------------------------------------- 4) Último entreno (4x1)

    static RemoteViews last(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.irontrack_widget_last);
        PendingIntent open = openApp(c, null, 400);
        if (open != null) v.setOnClickPendingIntent(R.id.last_root, open);

        String when = "ÚLTIMO ENTRENO";
        String title = "Aún no hay entrenos";
        String v1 = "–";
        String v2 = "–";
        String v3 = "–";
        JSONObject d = data(c);
        if (d != null) {
            JSONObject last = d.optJSONObject("lastWorkout");
            long lastTime = d.optLong("lastWorkoutTime", 0);
            if (last != null && lastTime > 0) {
                when = relativeDay(lastTime);
                title = last.optString("title", "Entreno");
                int mins = last.optInt("durationMin", 0);
                v1 = mins > 0 ? mins + "'" : "–";
                v2 = fmtVolume(last.optDouble("volumeKg", 0));
                v3 = String.valueOf(last.optInt("prs", 0));
            }
        }
        v.setTextViewText(R.id.last_when, when);
        v.setTextViewText(R.id.last_title, title);
        v.setTextViewText(R.id.last_v1, v1);
        v.setTextViewText(R.id.last_v2, v2);
        v.setTextViewText(R.id.last_v3, v3);
        return v;
    }

    // ------------------------------------------------- 5) Calendario del mes (2x2)

    static RemoteViews month(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.irontrack_widget_month);
        PendingIntent open = openApp(c, null, 500);
        if (open != null) v.setOnClickPendingIntent(R.id.month_root, open);

        JSONObject d = data(c);
        Set<Long> trained = new HashSet<>();
        if (d != null) {
            JSONArray arr = d.optJSONArray("trainedDays");
            if (arr != null) {
                for (int i = 0; i < arr.length(); i++) trained.add(startOfDay(arr.optLong(i, 0)));
            }
            long lastT = d.optLong("lastWorkoutTime", 0);
            if (lastT > 0) trained.add(startOfDay(lastT));
        }

        Calendar cal = Calendar.getInstance();
        int month = cal.get(Calendar.MONTH);
        long todayStart = startOfDay(now());
        cal.setTimeInMillis(todayStart);
        cal.set(Calendar.DAY_OF_MONTH, 1);
        long first = cal.getTimeInMillis();
        int daysInMonth = cal.getActualMaximum(Calendar.DAY_OF_MONTH);
        int lead = (cal.get(Calendar.DAY_OF_WEEK) + 5) % 7; // huecos antes del día 1 (lunes = 0)
        int rows = (int) Math.ceil((lead + daysInMonth) / 7.0);

        int cell = 34;
        int gap = 6;
        int w = 7 * cell + 6 * gap;
        int h = rows * (cell - 4) + (rows - 1) * gap;
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
        stroke.setStyle(Paint.Style.STROKE);
        stroke.setStrokeWidth(3f);
        stroke.setColor(C_TEXT);

        int count = 0;
        for (int i = 0; i < rows * 7; i++) {
            long day = startOfDay(first + (long) (i - lead) * DAY + DAY / 2);
            boolean inMonth = i >= lead && i < lead + daysInMonth;
            boolean done = trained.contains(day);
            int color;
            if (inMonth && done) {
                color = C_ACCENT;
                count++;
            } else if (!inMonth && done) {
                color = C_ACCENT_DIM;
            } else if (inMonth && day <= todayStart) {
                color = C_CELL;
            } else {
                color = C_CELL_FUTURE;
            }
            int col = i % 7;
            int row = i / 7;
            float x = col * (cell + gap);
            float y = row * (cell - 4 + gap);
            RectF r = new RectF(x, y, x + cell, y + cell - 4);
            p.setColor(color);
            canvas.drawRoundRect(r, 6f, 6f, p);
            if (day == todayStart && !done) {
                RectF ri = new RectF(r.left + 1.5f, r.top + 1.5f, r.right - 1.5f, r.bottom - 1.5f);
                canvas.drawRoundRect(ri, 5f, 5f, stroke);
            }
        }
        v.setImageViewBitmap(R.id.month_grid, bmp);
        v.setTextViewText(R.id.month_name, MONTHS[month]);
        v.setTextViewText(R.id.month_count, count + (count == 1 ? " día" : " días"));
        return v;
    }

    // ------------------------------------------------- 6) Músculos de la semana (2x2)

    static RemoteViews muscles(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.irontrack_widget_muscles);
        PendingIntent open = openApp(c, null, 600);
        if (open != null) v.setOnClickPendingIntent(R.id.muscles_root, open);

        JSONObject d = data(c);
        boolean sameWeek = d != null && d.optLong("syncedAt", 0) >= startOfWeek(now());
        Bitmap img = image(c, sameWeek ? "body_week" : "body_empty");
        if (img != null) v.setImageViewBitmap(R.id.muscles_img, img);
        String text;
        if (d == null) {
            text = "Abre la app para verlo";
        } else if (!sameWeek) {
            text = "Semana nueva: ¡a por ella!";
        } else {
            JSONObject m = d.optJSONObject("muscles");
            String missing = m != null ? m.optString("missing", "") : "";
            text = missing.isEmpty() ? "Todo trabajado esta semana" : "Falta: " + missing;
        }
        v.setTextViewText(R.id.muscles_missing, text);
        return v;
    }

    // ------------------------------------------------- 7) Descanso / entreno en curso (4x1)

    static RemoteViews rest(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.irontrack_widget_rest);
        JSONObject d = data(c);
        JSONObject act = d != null ? active(d) : null;
        PendingIntent open = openApp(c, act == null ? ACTION_START : null, 700);
        if (open != null) v.setOnClickPendingIntent(R.id.rest_root, open);

        long t = now();
        if (act == null) {
            v.setTextViewText(R.id.rest_kicker, "ENTRENO");
            v.setTextViewText(R.id.rest_sub, "Sin entreno en curso · toca para empezar");
            v.setViewVisibility(R.id.rest_timer, View.GONE);
            v.setChronometer(R.id.rest_timer, SystemClock.elapsedRealtime(), null, false);
            return v;
        }
        long restEnds = act.optLong("restEndsAt", 0);
        String next = act.optString("next", "");
        v.setViewVisibility(R.id.rest_timer, View.VISIBLE);
        if (restEnds > t) {
            v.setTextViewText(R.id.rest_kicker, "DESCANSO");
            v.setTextViewText(R.id.rest_sub, next.isEmpty() ? act.optString("title", "Entreno") : "Sigue: " + next);
            long base = SystemClock.elapsedRealtime() + (restEnds - t);
            v.setChronometer(R.id.rest_timer, base, null, true);
            if (Build.VERSION.SDK_INT >= 24) v.setChronometerCountDown(R.id.rest_timer, true);
        } else {
            int done = act.optInt("doneSets", 0);
            int total = act.optInt("totalSets", 0);
            v.setTextViewText(R.id.rest_kicker, "EN CURSO");
            v.setTextViewText(R.id.rest_sub, act.optString("title", "Entreno") + (total > 0 ? " · " + done + "/" + total + " series" : ""));
            long startTime = act.optLong("startTime", t);
            long base = SystemClock.elapsedRealtime() - Math.max(0, t - startTime);
            if (Build.VERSION.SDK_INT >= 24) v.setChronometerCountDown(R.id.rest_timer, false);
            v.setChronometer(R.id.rest_timer, base, null, true);
        }
        return v;
    }

    // --------------------------------------------------------- utilidades

    static int todayIndex() {
        int dow = Calendar.getInstance().get(Calendar.DAY_OF_WEEK); // domingo = 1 ... sábado = 7
        return (dow + 5) % 7; // lunes = 0 ... domingo = 6
    }

    private static String relativeDay(long t) {
        long today = startOfDay(now());
        long day = startOfDay(t);
        long diff = Math.round((today - day) / (double) DAY);
        if (diff <= 0) return "HOY";
        if (diff == 1) return "AYER";
        return "HACE " + diff + " DÍAS";
    }

    private static long startOfDay(long t) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(t);
        c.set(Calendar.HOUR_OF_DAY, 0);
        c.set(Calendar.MINUTE, 0);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        return c.getTimeInMillis();
    }

    private static boolean sameDay(long a, long b) {
        return startOfDay(a) == startOfDay(b);
    }

    private static long startOfWeek(long t) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(startOfDay(t));
        int daysSinceMonday = (c.get(Calendar.DAY_OF_WEEK) + 5) % 7;
        c.add(Calendar.DAY_OF_MONTH, -daysSinceMonday);
        return c.getTimeInMillis();
    }

    /** 12340 kg → "12,3 t"; 850 → "850 kg" */
    static String fmtVolume(double kg) {
        if (kg >= 10000) return String.valueOf(Math.round(kg / 100) / 10.0).replace('.', ',') + " t";
        return fmtKg(kg) + " kg";
    }

    /** 82.5 → "82,5"; 12340 → "12.340" */
    static String fmtKg(double v) {
        if (Math.abs(v - Math.rint(v)) < 0.001) {
            String s = String.valueOf((long) Math.rint(v));
            StringBuilder out = new StringBuilder();
            int n = s.length();
            for (int i = 0; i < n; i++) {
                out.append(s.charAt(i));
                int rest = n - 1 - i;
                if (rest > 0 && rest % 3 == 0 && s.charAt(i) != '-') out.append('.');
            }
            return out.toString();
        }
        return String.valueOf(Math.round(v * 100) / 100.0).replace('.', ',');
    }
}
