package __PACKAGE__;

__R_IMPORT__
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/**
 * Dibuja los 4 widgets de IronTrack a partir de los datos que manda la app.
 * Todo lo que depende del día ("hoy", "esta semana") se calcula aquí, para que
 * siga siendo correcto aunque no abras la app.
 */
public final class IronWidgetRenderer {

    public static final String PREFS = "irontrack_widget";
    public static final String KEY_DATA = "data";
    public static final String EXTRA_ACTION = "irontrack_action";
    public static final String ACTION_START = "start_today";

    private static final long DAY = 24L * 60 * 60 * 1000;
    private static final int COLOR_ON_DARK = 0xFF171717;
    private static final int COLOR_MUTED = 0xFF737373;

    private IronWidgetRenderer() {}

    /** Redibuja todos los widgets colocados, de los 4 tipos */
    public static void refreshAll(Context context) {
        AppWidgetManager m = AppWidgetManager.getInstance(context);
        for (Class<?> cls : new Class<?>[] {
                IronTrackWidgetProvider.class,
                IronStreakWidgetProvider.class,
                IronStartWidgetProvider.class,
                IronLastWidgetProvider.class}) {
            int[] ids = m.getAppWidgetIds(new ComponentName(context, cls));
            if (ids == null) continue;
            for (int id : ids) render(context, m, id, cls);
        }
    }

    static void render(Context context, AppWidgetManager m, int id, Class<?> cls) {
        RemoteViews v;
        if (cls == IronStreakWidgetProvider.class) {
            v = streak(context);
        } else if (cls == IronStartWidgetProvider.class) {
            v = start(context);
        } else if (cls == IronLastWidgetProvider.class) {
            v = last(context);
        } else {
            v = today(context);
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

    private static boolean trainedToday(JSONObject d) {
        long last = d.optLong("lastWorkoutTime", 0);
        return last > 0 && sameDay(last, System.currentTimeMillis());
    }

    private static int weeklyWorkouts(JSONObject d) {
        return d.optLong("syncedAt", 0) >= startOfWeek(System.currentTimeMillis()) ? d.optInt("weeklyWorkouts", 0) : 0;
    }

    private static int weekStreak(JSONObject d) {
        long last = d.optLong("lastWorkoutTime", 0);
        if (last < startOfWeek(System.currentTimeMillis()) - 7 * DAY) return 0;
        return d.optInt("weekStreak", 0);
    }

    private static boolean[] weekDays(JSONObject d) {
        boolean[] out = new boolean[7];
        JSONArray arr = d.optJSONArray("weekDays");
        boolean sameWeek = d.optLong("syncedAt", 0) >= startOfWeek(System.currentTimeMillis());
        if (arr != null && sameWeek) {
            for (int i = 0; i < Math.min(7, arr.length()); i++) out[i] = arr.optBoolean(i, false);
        }
        if (trainedToday(d)) out[todayIndex()] = true;
        return out;
    }

    private static JSONObject routineForToday(JSONObject d) {
        JSONArray week = d.optJSONArray("weekRoutines");
        if (week != null && week.length() == 7) {
            int idx = todayIndex();
            return week.isNull(idx) ? null : week.optJSONObject(idx);
        }
        return d.optJSONObject("todayRoutine");
    }

    private static String activeWorkout(JSONObject d) {
        if (d.isNull("activeWorkoutTitle")) return null;
        String t = d.optString("activeWorkoutTitle", "");
        return t.isEmpty() ? null : t;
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

    // ------------------------------------------------------- 1) Hoy toca

    static RemoteViews today(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.irontrack_widget);
        PendingIntent open = openApp(c, null, 100);
        if (open != null) v.setOnClickPendingIntent(R.id.widget_root, open);
        PendingIntent start = openApp(c, ACTION_START, 101);
        if (start != null) v.setOnClickPendingIntent(R.id.widget_start, start);

        String badge = "";
        String title = "Abre IronTrack para empezar";
        String subtitle = "";
        String[] lines = new String[] {"", "", ""};
        boolean showStart = false;

        JSONObject d = data(c);
        if (d != null) {
            int weekly = weeklyWorkouts(d);
            int streak = weekStreak(d);
            if (streak > 0) badge = "🔥 " + streak + " sem";
            String active = activeWorkout(d);

            if (active != null) {
                title = "⏱️ Entreno en curso";
                subtitle = active;
                showStart = true;
            } else if (trainedToday(d)) {
                title = "✅ Entreno de hoy hecho";
                JSONObject last = d.optJSONObject("lastWorkout");
                if (last != null) subtitle = last.optString("title", "") + " · " + fmtKg(last.optDouble("volumeKg", 0)) + " kg";
                lines[0] = weekly + (weekly == 1 ? " entreno" : " entrenos") + " esta semana";
                lines[1] = "¡Buen trabajo! 💪";
            } else {
                JSONObject routine = routineForToday(d);
                if (routine != null) {
                    showStart = true;
                    title = "Hoy toca: " + routine.optString("title", "Entreno");
                    int count = routine.optInt("exercisesCount", 0);
                    subtitle = count + (count == 1 ? " ejercicio" : " ejercicios") + " · "
                            + weekly + (weekly == 1 ? " entreno" : " entrenos") + " esta semana";
                    JSONArray exercises = routine.optJSONArray("exercises");
                    if (exercises != null) {
                        for (int i = 0; i < Math.min(3, exercises.length()); i++) {
                            JSONObject ex = exercises.optJSONObject(i);
                            if (ex == null) continue;
                            String name = ex.optString("name", "Ejercicio");
                            if (ex.has("previousWeight") && !ex.isNull("previousWeight")) {
                                lines[i] = "• " + name + " · " + fmtKg(ex.optDouble("previousWeight", 0))
                                        + " kg × " + ex.optInt("previousReps", 0);
                            } else {
                                lines[i] = "• " + name + " · " + ex.optInt("targetSets", 3) + "×" + ex.optInt("defaultReps", 10);
                            }
                        }
                    }
                } else {
                    title = "Crea tu primera rutina";
                    subtitle = "Toca para abrir la app";
                }
            }
        }

        v.setTextViewText(R.id.widget_badge, badge);
        v.setViewVisibility(R.id.widget_badge, showStart || badge.isEmpty() ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.widget_start, d != null && activeWorkout(d) != null ? "▶ Seguir" : "▶ Empezar");
        v.setViewVisibility(R.id.widget_start, showStart ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.widget_title, title);
        v.setTextViewText(R.id.widget_subtitle, subtitle);
        v.setViewVisibility(R.id.widget_subtitle, subtitle.isEmpty() ? View.GONE : View.VISIBLE);
        int[] ids = new int[] {R.id.widget_line1, R.id.widget_line2, R.id.widget_line3};
        for (int i = 0; i < ids.length; i++) {
            v.setTextViewText(ids[i], lines[i]);
            v.setViewVisibility(ids[i], lines[i].isEmpty() ? View.GONE : View.VISIBLE);
        }
        return v;
    }

    // ------------------------------------------------------- 2) Racha

    static RemoteViews streak(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.irontrack_widget_streak);
        PendingIntent open = openApp(c, null, 200);
        if (open != null) v.setOnClickPendingIntent(R.id.streak_root, open);

        JSONObject d = data(c);
        int streak = d != null ? weekStreak(d) : 0;
        int weekly = d != null ? weeklyWorkouts(d) : 0;
        boolean[] days = d != null ? weekDays(d) : new boolean[7];

        v.setTextViewText(R.id.streak_value, streak > 0 ? "🔥 " + streak : "0");
        v.setTextViewText(R.id.streak_label, streak == 1 ? "semana seguida" : "semanas seguidas");
        v.setTextViewText(R.id.streak_week, weekly + (weekly == 1 ? " entreno" : " entrenos") + " esta semana");

        int[] dayIds = new int[] {R.id.streak_d0, R.id.streak_d1, R.id.streak_d2, R.id.streak_d3,
                R.id.streak_d4, R.id.streak_d5, R.id.streak_d6};
        int today = todayIndex();
        for (int i = 0; i < 7; i++) {
            int bg;
            int color;
            if (days[i]) {
                bg = R.drawable.irontrack_day_on;
                color = COLOR_ON_DARK;
            } else if (i == today) {
                bg = R.drawable.irontrack_day_today;
                color = 0xFFF59E0B;
            } else {
                bg = R.drawable.irontrack_day_off;
                color = i > today ? 0xFF525252 : COLOR_MUTED;
            }
            v.setInt(dayIds[i], "setBackgroundResource", bg);
            v.setTextColor(dayIds[i], color);
        }
        return v;
    }

    // ------------------------------------------------------- 3) Empezar

    static RemoteViews start(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.irontrack_widget_start);
        PendingIntent start = openApp(c, ACTION_START, 300);
        if (start != null) v.setOnClickPendingIntent(R.id.start_root, start);

        String label = "EMPEZAR";
        String sub = "Toca para entrenar";
        JSONObject d = data(c);
        if (d != null) {
            String active = activeWorkout(d);
            if (active != null) {
                label = "SEGUIR";
                sub = active;
            } else {
                JSONObject routine = routineForToday(d);
                if (routine != null) sub = routine.optString("title", "Entreno");
                if (trainedToday(d)) sub = "Hoy ya entrenaste ✅";
            }
        }
        v.setTextViewText(R.id.start_label, label);
        v.setTextViewText(R.id.start_sub, sub);
        return v;
    }

    // ------------------------------------------------- 4) Último entreno

    static RemoteViews last(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.irontrack_widget_last);
        PendingIntent open = openApp(c, null, 400);
        if (open != null) v.setOnClickPendingIntent(R.id.last_root, open);

        String when = "ÚLTIMO ENTRENO";
        String title = "Aún no hay entrenos";
        String stats = "Toca para empezar";
        String prValue = "";
        String prName = "";

        JSONObject d = data(c);
        if (d != null) {
            JSONObject last = d.optJSONObject("lastWorkout");
            long lastTime = d.optLong("lastWorkoutTime", 0);
            if (last != null && lastTime > 0) {
                when = "ÚLTIMO ENTRENO · " + relativeDay(lastTime);
                title = last.optString("title", "Entreno");
                int sets = last.optInt("sets", 0);
                int mins = last.optInt("durationMin", 0);
                stats = fmtKg(last.optDouble("volumeKg", 0)) + " kg · " + sets + " series"
                        + (mins > 0 ? " · " + mins + " min" : "");
            }
            JSONObject pr = d.optJSONObject("lastPr");
            if (pr != null) {
                prValue = "🏆 " + fmtKg(pr.optDouble("value", 0)) + " kg";
                prName = pr.optString("exerciseName", "");
            }
        }
        v.setTextViewText(R.id.last_when, when);
        v.setTextViewText(R.id.last_title, title);
        v.setTextViewText(R.id.last_stats, stats);
        v.setTextViewText(R.id.last_pr_value, prValue);
        v.setTextViewText(R.id.last_pr_name, prName);
        v.setViewVisibility(R.id.last_pr_box, prValue.isEmpty() ? View.GONE : View.VISIBLE);
        return v;
    }

    // --------------------------------------------------------- utilidades

    static int todayIndex() {
        int dow = Calendar.getInstance().get(Calendar.DAY_OF_WEEK); // domingo = 1 ... sábado = 7
        return (dow + 5) % 7; // lunes = 0 ... domingo = 6
    }

    private static String relativeDay(long t) {
        long today = startOfDay(System.currentTimeMillis());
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
