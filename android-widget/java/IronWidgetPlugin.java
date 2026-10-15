package __PACKAGE__;

import android.content.Context;
import android.content.Intent;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Puente entre la app (JavaScript) y los widgets:
 *  - update(): guarda los datos y redibuja los widgets.
 *  - consumeAction(): devuelve la acción pulsada en un widget (p. ej. "Empezar").
 */
@CapacitorPlugin(name = "IronWidget")
public class IronWidgetPlugin extends Plugin {

    private String pendingAction = null;

    @Override
    public void load() {
        if (getActivity() != null) readAction(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (readAction(intent)) {
            JSObject ev = new JSObject();
            ev.put("action", pendingAction);
            notifyListeners("widgetAction", ev);
        }
    }

    private boolean readAction(Intent intent) {
        if (intent == null) return false;
        String action = intent.getStringExtra(IronWidgetRenderer.EXTRA_ACTION);
        if (action == null) return false;
        intent.removeExtra(IronWidgetRenderer.EXTRA_ACTION); // que no se repita al girar la pantalla
        pendingAction = action;
        return true;
    }

    @PluginMethod
    public void update(PluginCall call) {
        String data = call.getString("data");
        if (data == null) {
            call.reject("Faltan los datos del widget");
            return;
        }
        Context context = getContext();
        context.getSharedPreferences(IronWidgetRenderer.PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(IronWidgetRenderer.KEY_DATA, data)
                .apply();
        IronWidgetRenderer.refreshAll(context);
        call.resolve();
    }

    @PluginMethod
    public void consumeAction(PluginCall call) {
        JSObject ret = new JSObject();
        if (pendingAction != null) ret.put("action", pendingAction);
        pendingAction = null;
        call.resolve(ret);
    }
}
