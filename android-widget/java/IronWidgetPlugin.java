package __PACKAGE__;

import android.content.ClipData;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Puente entre la app (JavaScript) y los widgets:
 *  - update(): guarda los datos y redibuja los widgets.
 *  - consumeAction(): devuelve la acción pulsada en un widget (p. ej. "Empezar").
 *  - saveFile(): guarda un archivo de texto (copia de seguridad) en Descargas o lo comparte.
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

    /**
     * Guarda texto en un archivo.
     *  mode = "downloads": en la carpeta Descargas del móvil (Android 10 o superior, sin pedir permisos).
     *  mode = "share": abre el menú de compartir (WhatsApp, Drive, Archivos...).
     * Se hace en segundo plano para no bloquear la app.
     */
    @PluginMethod
    public void saveFile(PluginCall call) {
        final String data = call.getString("data");
        final String mode = call.getString("mode", "share");
        final String mime = call.getString("mimeType", "application/json");
        String rawName = call.getString("name", "irontrack-backup.json");
        final String name = rawName.replaceAll("[^A-Za-z0-9._-]", "_");
        if (data == null) {
            call.reject("Faltan los datos");
            return;
        }
        final Context ctx = getContext();
        new Thread(() -> {
            try {
                byte[] bytes = data.getBytes(StandardCharsets.UTF_8);
                if ("downloads".equals(mode) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, name);
                    values.put(MediaStore.Downloads.MIME_TYPE, mime);
                    values.put(MediaStore.Downloads.IS_PENDING, 1);
                    Uri uri = ctx.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) throw new Exception("No se pudo crear el archivo");
                    try (OutputStream out = ctx.getContentResolver().openOutputStream(uri)) {
                        if (out == null) throw new Exception("No se pudo escribir el archivo");
                        out.write(bytes);
                    }
                    values.clear();
                    values.put(MediaStore.Downloads.IS_PENDING, 0);
                    ctx.getContentResolver().update(uri, values, null, null);
                    JSObject ret = new JSObject();
                    ret.put("saved", "downloads");
                    ret.put("name", name);
                    call.resolve(ret);
                    return;
                }

                // Compartir (o Android 9 o anterior): archivo temporal + menú de compartir
                File dir = new File(ctx.getCacheDir(), "exports");
                if (!dir.exists()) dir.mkdirs();
                File file = new File(dir, name);
                try (FileOutputStream out = new FileOutputStream(file)) {
                    out.write(bytes);
                }
                final Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", file);
                final Intent send = new Intent(Intent.ACTION_SEND);
                send.setType(mime);
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.putExtra(Intent.EXTRA_SUBJECT, name);
                send.setClipData(ClipData.newRawUri(name, uri));
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                final Intent chooser = Intent.createChooser(send, "Guardar o enviar la copia");
                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                if (getActivity() == null) throw new Exception("La app no está abierta");
                getActivity().runOnUiThread(() -> {
                    try {
                        getActivity().startActivity(chooser);
                        JSObject ret = new JSObject();
                        ret.put("saved", "share");
                        ret.put("name", name);
                        call.resolve(ret);
                    } catch (Exception e) {
                        call.reject("No se pudo abrir el menú de compartir: " + e.getMessage());
                    }
                });
            } catch (Exception e) {
                call.reject("No se pudo guardar: " + e.getMessage());
            }
        }).start();
    }
}
