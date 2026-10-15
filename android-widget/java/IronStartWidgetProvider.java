package __PACKAGE__;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** Widget de IronTrack: Botón Empezar (2x1) */
public class IronStartWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            IronWidgetRenderer.render(context, manager, id, IronStartWidgetProvider.class);
        }
    }
}
