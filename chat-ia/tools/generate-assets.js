// Genera el icono, los iconos adaptativos de Android y las pantallas de inicio (splash).
// Uso: node tools/generate-assets.js   (necesita Playwright con Chromium)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const RES = path.join(ROOT, 'android/app/src/main/res');
const PLAY = path.join(ROOT, 'google-play');

const GRAD = `
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#9b5cf6"/><stop offset="0.5" stop-color="#6366f1"/><stop offset="1" stop-color="#2f7df6"/>
  </linearGradient>
  <radialGradient id="glow" cx="0.3" cy="0.2" r="0.8">
    <stop offset="0" stop-color="#fff" stop-opacity="0.28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </radialGradient>`;
const BUBBLE = 'M150 150h190c33 0 60 27 60 60v96c0 33-27 60-60 60h-94l-66 52c-8 6-18 0-17-9l6-43h-19c-33 0-60-27-60-60v-96c0-33 27-60 60-60z';
const SPARK = 'M392 76c5 0 8 3 9 8 6 33 18 45 51 51 5 1 8 4 8 9s-3 8-8 9c-33 6-45 18-51 51-1 5-4 8-9 8s-8-3-9-8c-6-33-18-45-51-51-5-1-8-4-8-9s3-8 8-9c33-6 45-18 51-51 1-5 4-8 9-8z';
const ART = `
  <path fill="#fff" d="${BUBBLE}"/>
  <circle cx="190" cy="258" r="19" fill="#7c5cf6"/><circle cx="250" cy="258" r="19" fill="#6a66f3"/><circle cx="310" cy="258" r="19" fill="#4f74f6"/>
  <path fill="#ffe27a" d="${SPARK}"/>`;
const ART_MONO = `
  <mask id="m"><rect x="-1000" y="-1000" width="3000" height="3000" fill="#fff"/>
    <circle cx="190" cy="258" r="19" fill="#000"/><circle cx="250" cy="258" r="19" fill="#000"/><circle cx="310" cy="258" r="19" fill="#000"/></mask>
  <path fill="#fff" mask="url(#m)" d="${BUBBLE}"/><path fill="#fff" d="${SPARK}"/>`;

// Centro visual del dibujo dentro del lienzo de 512
const CX = 275, CY = 248;
function vb(span) { return `${CX - span / 2} ${CY - span / 2} ${span} ${span}`; }

const svg = {
  // Icono de Google Play: cuadrado completo (Play redondea las esquinas)
  play: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb(560)}"><defs>${GRAD}</defs>
    <rect x="${CX - 280}" y="${CY - 280}" width="560" height="560" fill="url(#bg)"/>
    <rect x="${CX - 280}" y="${CY - 280}" width="560" height="560" fill="url(#glow)"/>${ART}</svg>`,
  // Icono clásico (Android < 8): cuadrado redondeado
  legacy: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${GRAD}</defs>
    <rect x="16" y="16" width="480" height="480" rx="104" fill="url(#bg)"/><rect x="16" y="16" width="480" height="480" rx="104" fill="url(#glow)"/>
    <g transform="translate(256 256) scale(0.82) translate(${-CX} ${-CY})">${ART}</g></svg>`,
  round: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${GRAD}</defs>
    <circle cx="256" cy="256" r="240" fill="url(#bg)"/><circle cx="256" cy="256" r="240" fill="url(#glow)"/>
    <g transform="translate(256 256) scale(0.74) translate(${-CX} ${-CY})">${ART}</g></svg>`,
  // Capas del icono adaptativo (108 dp; zona segura central de 66 dp)
  fg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb(760)}">${ART}</svg>`,
  bg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108"><defs>${GRAD}</defs>
    <rect width="108" height="108" fill="url(#bg)"/><rect width="108" height="108" fill="url(#glow)"/></svg>`,
  mono: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb(760)}"><defs></defs>${ART_MONO}</svg>`,
  // Icono para la splash de Android 12+ (288 dp, contenido dentro del círculo central)
  splashIcon: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 288 288"><defs>${GRAD}</defs>
    <g transform="translate(144 144)"><rect x="-80" y="-80" width="160" height="160" rx="36" fill="url(#bg)"/><rect x="-80" y="-80" width="160" height="160" rx="36" fill="url(#glow)"/>
    <g transform="scale(0.25) translate(${-CX} ${-CY})">${ART}</g></g></svg>`
};

function splashHtml(w, h) {
  const s = Math.min(w, h) * 0.26;
  return `<html><body style="margin:0;width:${w}px;height:${h}px;background:#0b0a1f;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;font-family:system-ui,Roboto,sans-serif">
    <div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 42%,rgba(139,92,246,.35),transparent 55%)"></div>
    <div style="width:${s}px;height:${s}px;position:relative">${svg.legacy}</div>
    <div style="position:relative;color:#fff;font-weight:800;font-size:${s * 0.24}px;margin-top:${s * 0.14}px;letter-spacing:.5px">Chat IA</div></body></html>`;
}

async function render(page, html, w, h, file, transparent) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><head><style>html,body{margin:0;background:transparent}svg{display:block;width:${w}px;height:${h}px}</style></head><body>${html}</body></html>`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file, omitBackground: !!transparent });
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

  fs.mkdirSync(PLAY, { recursive: true });
  await render(page, svg.play, 512, 512, path.join(PLAY, 'icono-512.png'), false);
  await render(page, svg.legacy, 512, 512, path.join(ROOT, 'resources/icon-rounded-512.png'), true);

  for (const [d, k] of Object.entries(dens)) {
    const dir = path.join(RES, 'mipmap-' + d);
    await render(page, svg.legacy, 48 * k, 48 * k, path.join(dir, 'ic_launcher.png'), true);
    await render(page, svg.round, 48 * k, 48 * k, path.join(dir, 'ic_launcher_round.png'), true);
    await render(page, svg.fg, 108 * k, 108 * k, path.join(dir, 'ic_launcher_foreground.png'), true);
    await render(page, svg.bg, 108 * k, 108 * k, path.join(dir, 'ic_launcher_background.png'), false);
    await render(page, svg.mono, 108 * k, 108 * k, path.join(dir, 'ic_launcher_monochrome.png'), true);
  }
  await render(page, svg.splashIcon, 288 * 4, 288 * 4, path.join(RES, 'drawable-xxxhdpi/splash_icon.png'), true);

  const splashes = {
    'drawable': [480, 320],
    'drawable-port-mdpi': [320, 480], 'drawable-port-hdpi': [480, 800], 'drawable-port-xhdpi': [720, 1280],
    'drawable-port-xxhdpi': [960, 1600], 'drawable-port-xxxhdpi': [1280, 1920],
    'drawable-land-mdpi': [480, 320], 'drawable-land-hdpi': [800, 480], 'drawable-land-xhdpi': [1280, 720],
    'drawable-land-xxhdpi': [1600, 960], 'drawable-land-xxxhdpi': [1920, 1280]
  };
  for (const [dir, [w, h]] of Object.entries(splashes)) {
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(splashHtml(w, h));
    await page.screenshot({ path: path.join(RES, dir, 'splash.png') });
  }
  await browser.close();
  console.log('Recursos generados');
})().catch(e => { console.error(e); process.exit(1); });
