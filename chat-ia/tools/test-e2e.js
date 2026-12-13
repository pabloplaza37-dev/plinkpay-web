// Prueba completa de la app en Chromium contra las APIs reales.
// Uso: node tools/test-e2e.js   (tarda unos minutos por el límite gratis de 45 s)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { serve, proxyConfig, installNativeBridge } = require('./lib-test');

const OUT = process.env.OUT_DIR || path.join(__dirname, '..', 'test-output');

let failures = 0;
function check(ok, label) {
  console.log((ok ? '  ✅ ' : '  ❌ ') + label);
  if (!ok) failures++;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await serve(8090);
  const browser = await chromium.launch({ proxy: proxyConfig() });
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'es-ES' });
  // Simulación del puente de Capacitor (lo que la app usa dentro de Android).
  // Con WEB_MODE=1 se prueba como web normal.
  const nativeCalls = [];
  if (!process.env.WEB_MODE) await installNativeBridge(ctx, nativeCalls);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto('http://localhost:8090/');

  console.log('1. Bienvenida con preguntas');
  check(await page.isVisible('#onboarding'), 'Se muestra la bienvenida la primera vez');
  await page.click('#obNext');
  check(await page.isDisabled('#obNext'), 'Sin apodo no deja continuar');
  await page.fill('#obBody input', 'Paolo');
  await page.click('#obNext');
  await page.click('#obBody .chip >> nth=0');
  await page.click('#obNext');
  await page.click('#obBody .option >> nth=1');
  await page.click('#obNext');
  await page.click('#obBody .option >> nth=0');
  await page.click('#obNext');
  check(await page.isDisabled('#obNext'), 'Hay que aceptar la privacidad para entrar');
  await page.click('#obBody .check');
  await page.click('#obNext');
  check(await page.isVisible('#app'), 'Entra en la app');
  check((await page.textContent('#emptyTitle')).includes('Paolo'), 'Saluda con el apodo');
  check((await page.$$('.suggestion')).length >= 4, 'Muestra las sugerencias de inicio');
  await page.screenshot({ path: path.join(OUT, '01-vacio.png') });

  console.log('2. Chat normal');
  await page.click('.suggestion >> text=Explícame los agujeros negros');
  check(await page.isVisible('#thinkingMsg'), 'Aparece "Pensando…"');
  check(await page.isDisabled('#sendBtn'), 'Botón enviar desactivado mientras espera');
  await page.waitForSelector('#thinkingMsg', { state: 'detached', timeout: 240000 });
  const reply1 = await page.textContent('.msg.ai >> nth=-1');
  check(!(await page.$('.bubble.error')) && reply1.length > 40, 'La IA responde: ' + reply1.slice(0, 80).replace(/\s+/g, ' '));
  await page.screenshot({ path: path.join(OUT, '02-chat.png') });

  console.log('3. Búsqueda en Internet');
  await page.click('#searchToggle');
  check((await page.getAttribute('#searchToggle', 'aria-pressed')) === 'true', 'Se activa el botón 🌐 Internet');
  await page.fill('#input', '¿Cuáles son las noticias de tecnología de hoy?');
  await page.click('#sendBtn');
  await page.waitForSelector('#thinkingMsg', { state: 'detached', timeout: 300000 });
  const srcCount = await page.$$eval('.msg.ai >> nth=-1', (n) => 0).catch(() => 0);
  const hasSources = await page.$$eval('.msg.ai:last-child .source-chip', (n) => n.length);
  const reply2 = await page.textContent('.msg.ai:last-child');
  check(hasSources > 0, 'La respuesta muestra fuentes de Internet (' + hasSources + ')');
  console.log('     ' + reply2.slice(0, 200).replace(/\s+/g, ' '));
  await page.screenshot({ path: path.join(OUT, '03-busqueda.png') });
  void srcCount;

  console.log('4. Imagen con el botón 🎨');
  await page.click('#searchToggle');
  await page.click('.format-chip[data-format="portrait"]');
  await page.fill('#input', 'un gato astronauta flotando en el espacio, ilustración colorida');
  await page.click('#paintBtn');
  check(!!(await page.waitForSelector('.img-card .skeleton', { timeout: 5000 }).catch(() => null)), 'Se muestra el esqueleto animado');
  await page.waitForTimeout(1500);
  console.log('     Estado: ' + (await page.textContent('.img-card:last-child .skeleton').catch(() => '')).replace(/\s+/g, ' '));
  const img = await page.waitForSelector('.img-card:last-child .img-frame img', { timeout: 300000 }).catch(() => null);
  check(!!img, 'La imagen se genera y se muestra');
  if (img) {
    const ratio = await page.$eval('.img-card:last-child .img-frame', (e) => e.style.aspectRatio);
    check(/768 \/ 1344/.test(ratio), 'Formato vertical 768x1344 (' + ratio + ')');
    const btns = await page.$$eval('.img-card:last-child .img-actions button', (b) => b.map((x) => x.textContent + (x.disabled ? '(off)' : '')));
    check(btns.length === 4 && !btns.some((t) => t.includes('(off)')), 'Botones Guardar / Compartir / Otra / Reportar activos');
  }
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, '04-imagen.png') });
  if (img && !process.env.WEB_MODE) {
    await page.click('.img-card:last-child .img-actions button >> nth=0');
    await page.click('.img-card:last-child .img-actions button >> nth=1');
    await page.waitForTimeout(1500);
    check(nativeCalls.some((c) => /^save:image\/jpeg \d{4,}/.test(c)), 'Guardar envía la imagen a la galería del móvil');
    check(nativeCalls.some((c) => /^share:image\/jpeg \d{4,}/.test(c)), 'Compartir abre el menú de compartir con la imagen');
  }

  console.log('5. Galería y lista de chats');
  await page.click('#menuBtn');
  await page.waitForTimeout(400);
  check((await page.$$('#chatList .chat-item')).length >= 1, 'El chat aparece en la lista de chats anteriores');
  await page.click('#galleryBtn');
  await page.waitForTimeout(600);
  check((await page.$$('#galleryGrid .g-item img')).length >= 1, 'La imagen aparece en la galería');
  await page.screenshot({ path: path.join(OUT, '05-galeria.png') });
  await page.click('#gallery [data-close]');

  console.log('6. Guardado en el móvil (recarga)');
  await page.reload();
  await page.waitForTimeout(800);
  check(await page.isVisible('#app') && !(await page.isVisible('#onboarding')), 'No repite la bienvenida al reabrir');
  check((await page.$$('#messages .msg')).length >= 6, 'El chat sigue guardado tras reabrir');
  await page.click('#newChatTopBtn');
  check(await page.isVisible('#emptyState'), '"Nuevo chat" deja la pantalla vacía');

  console.log('7. Seguridad: el texto de la IA se escapa');
  const html = await page.evaluate(() => window.__chatia.renderMarkdown('<img src=x onerror=alert(1)> **hola** <script>alert(2)</script>'));
  check(!/<img|<script/i.test(html) && /<strong>hola<\/strong>/.test(html), 'Sin HTML inyectado: ' + html.slice(0, 90));

  console.log('8. Sin internet');
  await ctx.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.waitForTimeout(300);
  check(await page.isVisible('#offlineBanner'), 'Aviso de "Sin conexión"');
  await page.fill('#input', 'hola');
  await page.click('#sendBtn');
  await page.waitForTimeout(300);
  check((await page.textContent('#toast')).includes('conexión'), 'Avisa al intentar enviar sin internet');
  await ctx.setOffline(false);

  console.log('9. localStorage roto no rompe la app');
  const p2 = await ctx.newPage();
  await p2.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('bloqueado'); } });
  });
  const p2errors = [];
  p2.on('pageerror', (e) => p2errors.push(e.message));
  await p2.goto('http://localhost:8090/');
  await p2.waitForTimeout(600);
  check(await p2.isVisible('#onboarding'), 'Arranca aunque localStorage falle');
  check(p2errors.length === 0, 'Sin errores JS con localStorage roto');

  console.log('10. Errores de consola');
  console.log('     Registro interno: ' + JSON.stringify(await page.evaluate(() => window.__chatia.debugLog)));
  // En navegador, Google Noticias no permite CORS (en Android se usa HTTP nativo): es esperado
  console.log('     Llamadas nativas: ' + nativeCalls.join(', '));
  const real = errors.filter((e) => !/net::ERR_INTERNET_DISCONNECTED|Failed to load resource|news\.google\.com/.test(e));
  check(real.length === 0, 'Sin errores JS (' + real.join(' | ').slice(0, 300) + ')');

  await browser.close();
  srv.close();
  console.log(failures ? '\n❌ ' + failures + ' fallo(s)' : '\n✅ TODO OK');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
