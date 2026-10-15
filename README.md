<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/71f5cef5-3438-4182-8c2a-e35be05a2404

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## IronTrack Pro (versión con amigos)

- `npm install` y `npm run build` genera la web en `dist/` (es la carpeta que va en `irontrack-pro-dist` para el APK).
- `npm run dev` arranca la app en local.
- `supabase/` contiene el SQL de referencia de la base de datos (duelo, cuentas, amigos y copia en la nube).
- `android-widget/` es el kit de widgets de Android y su instalador.
