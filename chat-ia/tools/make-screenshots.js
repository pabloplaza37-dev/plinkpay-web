// Paso 2 de las capturas: fotografía las pantallas reales de la app (con el contenido creado por
// make-content.js) y las compone en 1080x1920 con fondo degradado, marco de móvil y título.
// También crea el gráfico destacado de 1024x500.
// Uso: node tools/make-screenshots.js
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { serve, installNativeBridge } = require('./lib-test');

const ROOT = path.join(__dirname, '..');
const PROFILE = path.join(__dirname, '.shots-profile');
const RAW = path.join(__dirname, '.shots-raw');
const OUT = path.join(ROOT, 'google-play', 'capturas');
const PLAY = path.join(ROOT, 'google-play');

const VIEW = { width: 360, height: 758 }; // pantalla del móvil (sin barra de estado)
const SCALE = 3;

// Android usa Roboto; aquí usamos Inter, muy parecida
const FONT_CSS = 'html,body,button,input,textarea{font-family:Inter,Roboto,system-ui,sans-serif !important}';

async function settle(page) {
  await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete), null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(700);
}

async function openChat(page, id) {
  await page.evaluate((cid) => localStorage.setItem('chatia.current.v1', JSON.stringify(cid)), id);
  await page.reload();
  await page.addStyleTag({ content: FONT_CSS });
  await settle(page);
}

async function capture() {
  fs.rmSync(RAW, { recursive: true, force: true });
  fs.mkdirSync(RAW, { recursive: true });
  const ids = JSON.parse(fs.readFileSync(path.join(PROFILE, 'chats.json'), 'utf8'));
  const srv = await serve(8092); // mismo origen que make-content.js (los datos dependen del origen)
  const ctx = await chromium.launchPersistentContext(PROFILE, {
    viewport: VIEW, deviceScaleFactor: SCALE, isMobile: true, hasTouch: true, locale: 'es-ES', offline: false
  });
  await installNativeBridge(ctx, []);
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto('http://localhost:8092/');

  // 1. Crear imágenes
  await page.evaluate(() => localStorage.setItem('chatia.format.v1', JSON.stringify('square')));
  await openChat(page, ids.gato);
  await page.screenshot({ path: path.join(RAW, '1.png') });

  // 2. Chatear
  await openChat(page, ids.agujeros);
  await page.evaluate(() => { const c = document.getElementById('chat'); c.scrollTop = 0; });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(RAW, '2.png') });

  // 3. Formatos
  await page.evaluate(() => localStorage.setItem('chatia.format.v1', JSON.stringify('landscape')));
  await openChat(page, ids.formatos);
  await page.screenshot({ path: path.join(RAW, '3.png') });

  // 4. Guardar y compartir (visor + aviso de guardado)
  await page.click('.img-card >> nth=0 >> .img-frame img');
  await page.waitForTimeout(500);
  await page.click('#viewerActions button >> nth=0');
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(RAW, '4.png') });
  await page.click('#viewerClose');

  // 6. Asistente en el bolsillo (búsqueda en Internet con fuentes)
  await openChat(page, ids.busqueda);
  // Que se vea la pregunta y el principio de la respuesta
  await page.evaluate(() => {
    const c = document.getElementById('chat');
    const u = document.querySelectorAll('.msg.user');
    if (u.length) c.scrollTop += u[u.length - 1].getBoundingClientRect().top - c.getBoundingClientRect().top - 14;
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(RAW, '6.png') });
  // Extra: poema (por si se prefiere)
  await openChat(page, ids.poema);
  await page.screenshot({ path: path.join(RAW, 'extra-poema.png') });

  // Imágenes para el gráfico destacado
  const imgs = await page.evaluate(async () => {
    const out = [];
    const g = window.__chatia.state.gallery;
    for (const it of g) {
      const blob = await window.__chatia.imgDB.get(it.id);
      if (!blob) continue;
      const data = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
      out.push({ w: it.w, h: it.h, prompt: it.prompt, data });
    }
    return out;
  });
  await ctx.close();

  // 5. Sin registro (pantalla de bienvenida, perfil nuevo)
  const b = await chromium.launch();
  const p2 = await b.newPage({ viewport: VIEW, deviceScaleFactor: SCALE, isMobile: true, hasTouch: true, locale: 'es-ES' });
  await p2.goto('http://localhost:8092/');
  await p2.addStyleTag({ content: FONT_CSS });
  await settle(p2);
  await p2.screenshot({ path: path.join(RAW, '5.png') });
  await b.close();
  srv.close();
  return imgs;
}

const TITLES = [
  ['Crea imágenes con IA gratis', 'Dibujos, fotos, logos y arte en segundos'],
  ['Chatea con una IA inteligente', 'Pregunta, aprende y charla en español'],
  ['Elige el formato perfecto', 'Cuadrada, vertical u horizontal'],
  ['Guarda y comparte tus creaciones', 'Directo a tu galería o a tus amigos'],
  ['Sin registro y sin pagar', 'Abre la app y empieza a crear'],
  ['Tu asistente de IA en el bolsillo', 'Y también busca en Internet por ti']
];

function statusBar() {
  return `<div class="sb"><span>9:41</span><span class="sb-r">
    <svg viewBox="0 0 24 24"><path d="M2 20h3v-4H2zm5 0h3v-8H7zm5 0h3V8h-3zm5 0h3V4h-3z" fill="#fff"/></svg>
    <svg viewBox="0 0 24 24"><path d="M12 20l10-12C19 5.5 15.7 4 12 4S5 5.5 2 8z" fill="#fff"/></svg>
    <svg viewBox="0 0 24 24"><rect x="3" y="7" width="16" height="10" rx="2" fill="none" stroke="#fff" stroke-width="2"/><rect x="5" y="9" width="11" height="6" fill="#fff"/><rect x="20" y="10" width="2" height="4" fill="#fff"/></svg>
  </span></div>`;
}

function shotHtml(i, rawB64) {
  const [title, sub] = TITLES[i];
  return `<!DOCTYPE html><html><head><style>
  *{box-sizing:border-box;margin:0}
  body{width:1080px;height:1920px;overflow:hidden;font-family:Inter,sans-serif;color:#fff;
    background:radial-gradient(circle at 15% 10%,rgba(255,255,255,.18),transparent 40%),
      radial-gradient(circle at 90% 85%,rgba(56,189,248,.35),transparent 45%),
      linear-gradient(160deg,#3b0f8c 0%,#5b34e6 45%,#1d6ff2 100%);position:relative}
  .t{position:absolute;top:96px;left:60px;right:60px;text-align:center}
  h1{font-size:82px;line-height:1.08;font-weight:800;letter-spacing:-1.5px;text-shadow:0 6px 30px rgba(0,0,0,.25)}
  p{font-size:38px;font-weight:500;opacity:.88;margin-top:22px}
  .phone{position:absolute;left:50%;top:470px;transform:translateX(-50%);width:640px;height:1383px;border-radius:78px;
    background:#0d0c1d;padding:20px;box-shadow:0 40px 90px rgba(10,4,40,.55),inset 0 0 0 3px rgba(255,255,255,.12)}
  .screen{width:600px;height:1343px;border-radius:60px;overflow:hidden;background:#0b0a1f;position:relative}
  .sb{height:80px;display:flex;align-items:center;justify-content:space-between;padding:0 44px;font-size:30px;font-weight:600;background:#0b0a1f}
  .sb-r{display:flex;gap:10px}.sb-r svg{width:30px;height:30px}
  .cam{position:absolute;top:24px;left:50%;transform:translateX(-50%);width:30px;height:30px;border-radius:50%;background:#000;box-shadow:0 0 0 3px #1a1830}
  .app{display:block;width:600px;height:1263px}
  </style></head><body>
  <div class="t"><h1>${title}</h1><p>${sub}</p></div>
  <div class="phone"><div class="screen">${statusBar()}<div class="cam"></div><img class="app" src="data:image/png;base64,${rawB64}"></div></div>
  </body></html>`;
}

function featureHtml(icon, imgs) {
  const pick = imgs.slice(0, 3);
  const cards = pick.map((im, i) => {
    const h = 330;
    const w = Math.round(h * im.w / im.h);
    const rot = [-8, 4, -3][i];
    const pos = [[590, 60], [770, 36], [655, 268]][i];
    return `<img src="${im.data}" style="position:absolute;left:${pos[0]}px;top:${pos[1]}px;height:${i === 2 ? 200 : h}px;width:${i === 2 ? Math.round(200 * im.w / im.h) : w}px;object-fit:cover;border-radius:22px;transform:rotate(${rot}deg);box-shadow:0 20px 50px rgba(0,0,0,.45);border:4px solid rgba(255,255,255,.85)">`;
  }).join('');
  return `<!DOCTYPE html><html><head><style>
  *{margin:0;box-sizing:border-box}
  body{width:1024px;height:500px;overflow:hidden;font-family:Inter,sans-serif;color:#fff;position:relative;
    background:radial-gradient(circle at 10% 0%,rgba(255,255,255,.2),transparent 40%),linear-gradient(135deg,#4c1d95 0%,#6d4af0 45%,#2563eb 100%)}
  .l{position:absolute;left:64px;top:0;bottom:0;width:520px;display:flex;flex-direction:column;justify-content:center}
  .icon{width:116px;height:116px;border-radius:28px;box-shadow:0 14px 34px rgba(0,0,0,.35)}
  h1{font-size:62px;font-weight:800;letter-spacing:-1px;line-height:1.05;margin-top:26px}
  p{font-size:28px;font-weight:500;opacity:.92;margin-top:14px;line-height:1.3}
  .tag{align-self:flex-start;display:inline-block;margin-top:20px;background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.35);padding:8px 18px;border-radius:999px;font-size:22px;font-weight:700}
  </style></head><body>
  <div class="l"><img class="icon" src="data:image/png;base64,${icon}"><h1>Chat IA: Imágenes</h1>
  <p>Chatea, crea imágenes y busca en Internet con IA</p><span class="tag">100 % gratis · sin registro</span></div>
  ${cards}
  </body></html>`;
}

(async () => {
  const imgs = await capture();
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  for (let i = 0; i < 6; i++) {
    const raw = fs.readFileSync(path.join(RAW, (i + 1) + '.png')).toString('base64');
    await page.setContent(shotHtml(i, raw));
    await page.waitForTimeout(300);
    const name = String(i + 1).padStart(2, '0') + '-' + TITLES[i][0].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/-$/, '') + '.png';
    await page.screenshot({ path: path.join(OUT, name) });
    console.log('Captura:', name);
  }
  const icon = fs.readFileSync(path.join(PLAY, 'icono-512.png')).toString('base64');
  const fg = await b.newPage({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
  // Para el gráfico, mejor imágenes de distinto formato: vertical, cuadrada, horizontal
  const ordered = [imgs.find((x) => x.h > x.w), imgs.find((x) => x.h === x.w), imgs.find((x) => x.w > x.h)].filter(Boolean);
  await fg.setContent(featureHtml(icon, ordered.length >= 3 ? ordered : imgs));
  await fg.waitForTimeout(400);
  await fg.screenshot({ path: path.join(PLAY, 'grafico-destacado-1024x500.png') });
  console.log('Gráfico destacado listo');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
