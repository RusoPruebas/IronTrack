const sharp = require('/home/claude/src-app/node_modules/sharp');
const fs = require('fs');
const path = require('path');
const KIT = '/home/claude/widget-kit/irontrack-widget/res';
const PUB = '/home/claude/src-app/public';
const png = (svg, size) => sharp(svg, { density: 400 }).resize(size, size).png();
(async () => {
  // ---- PWA ----
  fs.copyFileSync('icon-full.svg', path.join(PUB, 'icon.svg'));
  await png('icon-full.svg', 192).toFile(path.join(PUB, 'pwa-192x192.png'));
  await png('icon-full.svg', 512).toFile(path.join(PUB, 'pwa-512x512.png'));
  await png('icon-maskable.svg', 512).toFile(path.join(PUB, 'pwa-maskable-512x512.png'));
  await png('icon-square.svg', 180).toFile(path.join(PUB, 'apple-touch-icon.png'));

  // ---- Android: iconos ----
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  const circle = (s) => Buffer.from(`<svg width="${s}" height="${s}"><circle cx="${s/2}" cy="${s/2}" r="${s/2}" fill="#fff"/></svg>`);
  const fgbg = await sharp('bg-1024.png').composite([{ input: 'fg-1024.png' }]).png().toBuffer();
  for (const [d, k] of Object.entries(dens)) {
    const dir = path.join(KIT, `mipmap-${d}`);
    fs.mkdirSync(dir, { recursive: true });
    const legacy = Math.round(48 * k);
    const adaptive = Math.round(108 * k);
    await png('icon-full.svg', legacy).toFile(path.join(dir, 'ic_launcher.png'));
    const roundBase = await sharp(fgbg).resize(legacy, legacy).png().toBuffer();
    await sharp(roundBase).composite([{ input: circle(legacy), blend: 'dest-in' }]).png().toFile(path.join(dir, 'ic_launcher_round.png'));
    await png('fg.svg', adaptive).toFile(path.join(dir, 'ic_launcher_foreground.png'));
    await png('bg.svg', adaptive).toFile(path.join(dir, 'ic_launcher_background.png'));
    await png('mono.svg', adaptive).toFile(path.join(dir, 'ic_launcher_monochrome.png'));
  }
  const any = path.join(KIT, 'mipmap-anydpi-v26');
  fs.mkdirSync(any, { recursive: true });
  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome" />
</adaptive-icon>
`;
  fs.writeFileSync(path.join(any, 'ic_launcher.xml'), adaptiveXml);
  fs.writeFileSync(path.join(any, 'ic_launcher_round.xml'), adaptiveXml);

  // ---- Android: pantalla de carga ----
  const splashSizes = {
    'drawable': [480, 320],
    'drawable-land-mdpi': [480, 320], 'drawable-land-hdpi': [800, 480], 'drawable-land-xhdpi': [1280, 720],
    'drawable-land-xxhdpi': [1600, 960], 'drawable-land-xxxhdpi': [1920, 1280],
    'drawable-port-mdpi': [320, 480], 'drawable-port-hdpi': [480, 800], 'drawable-port-xhdpi': [720, 1280],
    'drawable-port-xxhdpi': [960, 1600], 'drawable-port-xxxhdpi': [1280, 1920],
  };
  for (const [dir, [w, h]] of Object.entries(splashSizes)) {
    const s = Math.round(Math.min(w, h) * 0.34);
    const logo = await png('icon-full.svg', s).toBuffer();
    fs.mkdirSync(path.join(KIT, dir), { recursive: true });
    await sharp({ create: { width: w, height: h, channels: 4, background: '#0E0E0E' } })
      .composite([{ input: logo, left: Math.round((w - s) / 2), top: Math.round((h - s) / 2) }])
      .png().toFile(path.join(KIT, dir, 'splash.png'));
  }
  console.log('listo');
})();
