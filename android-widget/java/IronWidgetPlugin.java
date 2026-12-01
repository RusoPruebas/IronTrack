package __PACKAGE__;

import android.app.Activity;
import android.content.ClipData;
import android.graphics.Color;
import android.view.View;
import android.view.Window;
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
 *  - saveFile(): guarda un archivo (copia de seguridad o imagen del resumen) en Descargas/galería o lo comparte.
 */
@CapacitorPlugin(name = "IronWidget")
public class IronWidgetPlugin extends Plugin {

    private String pendingAction = null;

    @Override
    public void load() {
        if (getActivity() != null) {
            readAction(getActivity().getIntent());
            paintSystemBars(getActivity());
        }
    }

    /** Fondo de la app: barra de estado (hora, batería) y barra de navegación del mismo color */
    private static final int APP_BG = Color.parseColor("#0B0B0C");

    @SuppressWarnings("deprecation")
    private void paintSystemBars(Activity activity) {
        activity.runOnUiThread(() -> {
            try {
                Window w = activity.getWindow();
                // Lo que se ve detrás de las barras (Android 15+ dibuja de borde a borde)
                w.getDecorView().setBackgroundColor(APP_BG);
                if (bridge != null && bridge.getWebView() != null) {
                    bridge.getWebView().setBackgroundColor(APP_BG);
                    // Sin barra de desplazamiento al hacer scroll
                    bridge.getWebView().setVerticalScrollBarEnabled(false);
                    bridge.getWebView().setHorizontalScrollBarEnabled(false);
                }
                if (Build.VERSION.SDK_INT < 35) {
                    w.setStatusBarColor(APP_BG);
                    w.setNavigationBarColor(APP_BG);
                }
                // Iconos blancos sobre fondo oscuro
                if (Build.VERSION.SDK_INT >= 30) {
                    android.view.WindowInsetsController c = w.getInsetsController();
                    if (c != null) {
                        c.setSystemBarsAppearance(0,
                            android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
                    }
                } else {
                    View d = w.getDecorView();
                    int f = d.getSystemUiVisibility();
                    f &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    if (Build.VERSION.SDK_INT >= 26) f &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    d.setSystemUiVisibility(f);
                }
            } catch (Exception ignored) {
                // Si algo falla, la app sigue igual
            }
        });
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
        // Imágenes ya dibujadas por la app (mancuerna, mapa muscular): PNG en base64
        JSObject images = call.getObject("images");
        if (images != null) {
            java.util.Iterator<String> keys = images.keys();
            while (keys.hasNext()) {
                String name = keys.next();
                if (!name.matches("[a-z0-9_]{1,40}")) continue;
                String b64 = images.optString(name, null);
                if (b64 == null) continue;
                try {
                    int comma = b64.indexOf(',');
                    byte[] bytes = android.util.Base64.decode(comma >= 0 ? b64.substring(comma + 1) : b64, android.util.Base64.DEFAULT);
                    File dir = new File(context.getFilesDir(), IronWidgetRenderer.IMAGE_DIR);
                    if (!dir.exists()) dir.mkdirs();
                    try (FileOutputStream out = new FileOutputStream(new File(dir, name + ".png"))) {
                        out.write(bytes);
                    }
                } catch (Exception ignored) {
                    // Una imagen dañada no debe impedir actualizar el resto
                }
            }
        }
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
        final boolean isBase64 = Boolean.TRUE.equals(call.getBoolean("base64", false));
        String rawName = call.getString("name", "irontrack-backup.json");
        final String name = rawName.replaceAll("[^A-Za-z0-9._-]", "_");
        if (data == null) {
            call.reject("Faltan los datos");
            return;
        }
        final Context ctx = getContext();
        new Thread(() -> {
            try {
                byte[] bytes;
                if (isBase64) {
                    String b64 = data.contains(",") ? data.substring(data.indexOf(',') + 1) : data;
                    bytes = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
                } else {
                    bytes = data.getBytes(StandardCharsets.UTF_8);
                }
                boolean image = mime.startsWith("image/");
                if ("downloads".equals(mode) && image && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    // Imágenes: a la galería (Imágenes/IronTrack)
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, name);
                    values.put(MediaStore.Images.Media.MIME_TYPE, mime);
                    values.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/IronTrack");
                    values.put(MediaStore.Images.Media.IS_PENDING, 1);
                    Uri uri = ctx.getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) throw new Exception("No se pudo crear la imagen");
                    try (OutputStream out = ctx.getContentResolver().openOutputStream(uri)) {
                        if (out == null) throw new Exception("No se pudo escribir la imagen");
                        out.write(bytes);
                    }
                    values.clear();
                    values.put(MediaStore.Images.Media.IS_PENDING, 0);
                    ctx.getContentResolver().update(uri, values, null, null);
                    JSObject ret = new JSObject();
                    ret.put("saved", "gallery");
                    ret.put("name", name);
                    call.resolve(ret);
                    return;
                }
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
                final Intent chooser = Intent.createChooser(send, image ? "Compartir" : "Guardar o enviar la copia");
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
