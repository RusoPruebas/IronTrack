#!/usr/bin/env python3
"""
Instala el widget de IronTrack en tu proyecto Android de Capacitor.

Uso (desde la carpeta que tiene android/ y capacitor.config.json):
    python3 irontrack-widget/instalar-widget.py

Se puede ejecutar varias veces: si algo ya está instalado, no lo duplica.
"""
import os
import re
import shutil
import sys

KIT = os.path.dirname(os.path.abspath(__file__))


def fail(msg):
    print(f"\n❌ {msg}")
    sys.exit(1)


def find_root():
    if len(sys.argv) > 1:
        return os.path.abspath(sys.argv[1])
    for cand in (os.getcwd(), os.path.dirname(KIT)):
        if os.path.isdir(os.path.join(cand, "android", "app", "src", "main")):
            return cand
    fail("No encuentro la carpeta android/. Ejecuta el script desde ~/irontrack.")


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def write(path, text, backup=False):
    if backup and os.path.exists(path) and not os.path.exists(path + ".antes-widget"):
        shutil.copy2(path, path + ".antes-widget")
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


def main():
    root = find_root()
    main_dir = os.path.join(root, "android", "app", "src", "main")
    java_root = os.path.join(main_dir, "java")

    # 1) Localizar MainActivity y su paquete
    activity = None
    for dirpath, _, files in os.walk(java_root):
        for name in ("MainActivity.java", "MainActivity.kt"):
            if name in files:
                activity = os.path.join(dirpath, name)
                break
        if activity:
            break
    if not activity:
        fail("No encuentro MainActivity.java en android/app/src/main/java.")

    act_src = read(activity)
    m = re.search(r"^\s*package\s+([\w.]+)", act_src, re.M)
    if not m:
        fail("No puedo leer el paquete de MainActivity.")
    package = m.group(1)

    # namespace de Gradle (de él sale la clase R)
    namespace = package
    for gradle in ("build.gradle", "build.gradle.kts"):
        gp = os.path.join(root, "android", "app", gradle)
        if os.path.exists(gp):
            g = re.search(r"namespace\s*=?\s*[\"']([\w.]+)[\"']", read(gp))
            if g:
                namespace = g.group(1)
            break
    r_import = "" if namespace == package else f"import {namespace}.R;"

    print(f"📦 Paquete de la app: {package}")
    if r_import:
        print(f"   (recursos en {namespace})")

    # 2) Copiar las clases Java junto a MainActivity
    act_dir = os.path.dirname(activity)
    for name in sorted(os.listdir(os.path.join(KIT, "java"))):
        if not name.endswith(".java") or ":" in name:
            continue
        src = read(os.path.join(KIT, "java", name))
        src = src.replace("__PACKAGE__", package).replace("__R_IMPORT__", r_import)
        write(os.path.join(act_dir, name), src)
        print(f"✅ {name}")

    # 3) Copiar recursos: widgets, icono de la app y pantalla de carga
    res_src = os.path.join(KIT, "res")
    copied = 0
    for dirpath, _, files in os.walk(res_src):
        rel = os.path.relpath(dirpath, res_src)
        dst_dir = os.path.join(main_dir, "res", rel)
        os.makedirs(dst_dir, exist_ok=True)
        for f in files:
            # Windows añade archivos "xxx:Zone.Identifier" al copiar: Android no los acepta
            if ":" in f or not (f.endswith(".xml") or f.endswith(".png")):
                continue
            shutil.copy2(os.path.join(dirpath, f), os.path.join(dst_dir, f))
            copied += 1
    print(f"✅ {copied} recursos (widgets, icono y pantalla de carga)")
    # Limpieza de restos "Zone.Identifier" en res/
    for dirpath, _, files in os.walk(os.path.join(main_dir, "res")):
        for f in files:
            if ":" in f:
                os.remove(os.path.join(dirpath, f))

    # 4) Registrar los widgets en AndroidManifest.xml
    manifest_path = os.path.join(main_dir, "AndroidManifest.xml")
    manifest = read(manifest_path)
    widgets = [
        ("IronTrackWidgetProvider", "IronTrack · Hoy toca", "irontrack_widget_info"),
        ("IronStreakWidgetProvider", "IronTrack · Racha", "irontrack_widget_streak_info"),
        ("IronStartWidgetProvider", "IronTrack · Empezar", "irontrack_widget_start_info"),
        ("IronLastWidgetProvider", "IronTrack · Último entreno", "irontrack_widget_last_info"),
        ("IronMonthWidgetProvider", "IronTrack · Calendario del mes", "irontrack_widget_month_info"),
        ("IronMusclesWidgetProvider", "IronTrack · Músculos de la semana", "irontrack_widget_muscles_info"),
        ("IronRestWidgetProvider", "IronTrack · Descanso", "irontrack_widget_rest_info"),
    ]
    if "</application>" not in manifest:
        fail("AndroidManifest.xml no tiene </application>.")
    changed = False
    # La primera versión del widget se llamaba solo "IronTrack"
    old_label = f'android:name="{package}.IronTrackWidgetProvider"\n            android:exported="false"\n            android:label="IronTrack"'
    if old_label in manifest:
        manifest = manifest.replace(old_label, old_label[:-1] + ' · Hoy toca"')
        changed = True
    for cls, label, info in widgets:
        if f".{cls}\"" in manifest:
            continue
        receiver = f"""        <receiver
            android:name="{package}.{cls}"
            android:exported="false"
            android:label="{label}">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/{info}" />
        </receiver>
"""
        idx = manifest.rindex("</application>")
        manifest = manifest[:idx].rstrip(" ") + receiver + "    " + manifest[idx:]
        changed = True
        print(f"✅ AndroidManifest.xml: widget «{label}»")
    # Permiso de vibración (vibrar al marcar series, récords...)
    if "android.permission.VIBRATE" not in manifest:
        idx = manifest.index("<application")
        manifest = manifest[:idx] + '<uses-permission android:name="android.permission.VIBRATE" />\n    ' + manifest[idx:]
        changed = True
        print("✅ AndroidManifest.xml: permiso de vibración")
    # Cámara (escanear el QR de una rutina compartida)
    if "android.permission.CAMERA" not in manifest:
        idx = manifest.index("<application")
        manifest = manifest[:idx] + '<uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n    ' + manifest[idx:]
        changed = True
        print("✅ AndroidManifest.xml: permiso de cámara (QR de rutinas)")
    if changed:
        write(manifest_path, manifest, backup=True)
    else:
        print("ℹ️  Los widgets ya estaban en AndroidManifest.xml")

    # 5) Registrar el plugin en MainActivity
    if "IronWidgetPlugin" in act_src:
        print("ℹ️  MainActivity ya registraba el plugin")
    else:
        is_kotlin = activity.endswith(".kt")
        register = "registerPlugin(IronWidgetPlugin::class.java)" if is_kotlin else "registerPlugin(IronWidgetPlugin.class);"
        new_src = act_src
        if re.search(r"super\.onCreate\(", new_src):
            new_src = re.sub(r"(\n(\s*))super\.onCreate\(", rf"\1{register}\n\2super.onCreate(", new_src, count=1)
        else:
            if is_kotlin:
                method = (
                    "\n    override fun onCreate(savedInstanceState: Bundle?) {\n"
                    f"        {register}\n"
                    "        super.onCreate(savedInstanceState)\n"
                    "    }\n"
                )
            else:
                method = (
                    "\n    @Override\n"
                    "    public void onCreate(Bundle savedInstanceState) {\n"
                    f"        {register}\n"
                    "        super.onCreate(savedInstanceState);\n"
                    "    }\n"
                )
            cls = re.search(r"class\s+MainActivity\b[^{]*\{", new_src)
            if not cls:
                fail("No entiendo MainActivity. Pásame el archivo y lo hago a mano.")
            end = cls.end()
            rest = new_src[end:]
            # Clase vacía "{}" → la dejamos con el método dentro
            if rest.lstrip().startswith("}"):
                new_src = new_src[:end] + method + rest.lstrip()
            else:
                new_src = new_src[:end] + method + rest
            if "import android.os.Bundle" not in new_src:
                imp = "import android.os.Bundle" + ("" if is_kotlin else ";")
                new_src = re.sub(r"(^\s*package\s+[\w.]+;?\s*\n)", rf"\1\n{imp}\n", new_src, count=1, flags=re.M)
        write(activity, new_src, backup=True)
        print(f"✅ {os.path.basename(activity)} (plugin registrado)")

    print(
        "\n🎉 Widgets e icono instalados. Ahora:\n"
        "   npx cap sync android\n"
        "   cd android && ./gradlew assembleDebug\n"
        "\nSe guardó una copia de los archivos modificados con la extensión .antes-widget"
    )


if __name__ == "__main__":
    main()
