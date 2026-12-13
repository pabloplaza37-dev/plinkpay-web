// Paso 1 de las capturas: usa la app de verdad para crear conversaciones e imágenes reales
// y las deja guardadas en un perfil de navegador (tools/.shots-profile).
// Uso: node tools/make-content.js   (tarda varios minutos por el límite gratis)
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { serve, proxyConfig, installNativeBridge } = require('./lib-test');

const PROFILE = path.join(__dirname, '.shots-profile');

async function waitIdle(page, label) {
  await page.waitForSelector('#thinkingMsg', { state: 'detached', timeout: 400000 });
  const err = await page.$('.bubble.error');
  if (err) throw new Error(label + ': la IA devolvió error');
}
async function waitImages(page, label) {
  await page.waitForFunction(() => {
    const st = window.__chatia.state;
    const c = st.chats.find((x) => x.id === st.currentId);
    return c && c.messages.filter((m) => m.type === 'image').every((m) => m.status === 'done' || m.status === 'error');
  }, null, { timeout: 900000, polling: 2000 });
  const bad = await page.evaluate(() => {
    const st = window.__chatia.state;
    const c = st.chats.find((x) => x.id === st.currentId);
    return c.messages.filter((m) => m.type === 'image' && m.status !== 'done').length;
  });
  if (bad) throw new Error(label + ': ' + bad + ' imagen(es) fallaron');
}
async function send(page, text) {
  await page.fill('#input', text);
  await page.click('#sendBtn');
}
async function paint(page, text, format) {
  await page.click('.format-chip[data-format="' + format + '"]');
  await page.fill('#input', text);
  await page.click('#paintBtn');
}
async function newChat(page) { await page.click('#newChatTopBtn'); }

const ONLY = process.env.ONLY || '';

(async () => {
  if (!ONLY) fs.rmSync(PROFILE, { recursive: true, force: true });
  const srv = await serve(8092);
  const ctx = await chromium.launchPersistentContext(PROFILE, {
    proxy: proxyConfig(), viewport: { width: 360, height: 758 }, isMobile: true, hasTouch: true, locale: 'es-ES'
  });
  await installNativeBridge(ctx, []);
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto('http://localhost:8092/');

  if (ONLY === 'busqueda') {
    const ids = JSON.parse(fs.readFileSync(path.join(PROFILE, 'chats.json'), 'utf8'));
    await page.evaluate((old) => {
      const st = window.__chatia.state;
      st.chats = st.chats.filter((c) => c.id !== old);
      localStorage.setItem('chatia.chats.v1', JSON.stringify(st.chats));
    }, ids.busqueda);
    await page.reload();
    await newChat(page);
    await page.click('#searchToggle');
    await send(page, 'Busca en Internet qué es la aurora boreal y dónde se puede ver');
    await waitIdle(page, 'busqueda');
    await page.click('#searchToggle');
    ids.busqueda = await page.evaluate(() => window.__chatia.state.currentId);
    fs.writeFileSync(path.join(PROFILE, 'chats.json'), JSON.stringify(ids));
    await ctx.close(); srv.close();
    console.log('Chat de búsqueda rehecho');
    return;
  }

  // Bienvenida
  await page.click('#obNext');
  await page.fill('#obBody input', 'Alex');
  await page.click('#obNext');
  await page.click('#obBody .chip >> text=Crear arte');
  await page.click('#obBody .chip >> text=Estudiar');
  await page.click('#obNext');
  await page.click('#obNext'); // respuestas equilibradas
  await page.click('#obNext'); // estilo: que decida la IA
  await page.click('#obBody .check');
  await page.click('#obNext');

  console.log('Chat 1: gato astronauta');
  await page.click('.format-chip[data-format="square"]');
  await send(page, 'Dibuja un gato astronauta');
  await waitIdle(page, 'gato');
  await waitImages(page, 'gato');
  const t1 = await page.evaluate(() => window.__chatia.state.currentId);

  console.log('Chat 2: agujeros negros');
  await newChat(page);
  await send(page, 'Explícame los agujeros negros de forma sencilla');
  await waitIdle(page, 'agujeros');
  const t2 = await page.evaluate(() => window.__chatia.state.currentId);

  console.log('Chat 3: formatos');
  await newChat(page);
  await paint(page, 'una ciudad futurista con luces de neón de noche bajo la lluvia, estilo cinematográfico', 'portrait');
  await paint(page, 'un paisaje de montañas al atardecer con un lago que refleja el cielo, fotografía profesional', 'landscape');
  await waitImages(page, 'formatos');
  const t3 = await page.evaluate(() => window.__chatia.state.currentId);

  console.log('Chat 4: búsqueda en Internet');
  await newChat(page);
  await page.click('#searchToggle');
  await send(page, 'Busca en Internet qué es la aurora boreal y dónde se puede ver');
  await waitIdle(page, 'busqueda');
  await page.click('#searchToggle');
  const t4 = await page.evaluate(() => window.__chatia.state.currentId);

  console.log('Chat 5: poema');
  await newChat(page);
  await send(page, 'Escríbeme un poema corto sobre el mar');
  await waitIdle(page, 'poema');
  const t5 = await page.evaluate(() => window.__chatia.state.currentId);

  fs.writeFileSync(path.join(PROFILE, 'chats.json'), JSON.stringify({ gato: t1, agujeros: t2, formatos: t3, busqueda: t4, poema: t5 }));
  await ctx.close();
  srv.close();
  console.log('Contenido creado');
})().catch((e) => { console.error(e); process.exit(1); });
