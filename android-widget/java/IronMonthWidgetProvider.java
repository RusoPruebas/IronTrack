package __PACKAGE__;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** Widget de IronTrack: Calendario del mes (2x2) */
public class IronMonthWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            IronWidgetRenderer.render(context, manager, id, IronMonthWidgetProvider.class);
        }
    }
}
