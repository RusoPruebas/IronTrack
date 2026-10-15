package __PACKAGE__;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** Widget de IronTrack: Último entreno y récord (4x1) */
public class IronLastWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            IronWidgetRenderer.render(context, manager, id, IronLastWidgetProvider.class);
        }
    }
}
