// Utilidades compartidas por las pruebas y las capturas:
// servidor local de www/ y simulación del puente de Capacitor (como dentro de Android).
const { request } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const WWW = path.join(__dirname, '..', 'www');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' };

function serve(port) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const p = path.join(WWW, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
      if (!p.startsWith(WWW) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(res);
    }).listen(port, () => resolve(srv));
  });
}

function proxyConfig() {
  return process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
}

// Instala en el contexto un window.Capacitor falso: CapacitorHttp hace la petición desde Node
// (igual que el HTTP nativo de Android: sin cabecera Origin) e ImageTools registra las llamadas.
async function installNativeBridge(ctx, nativeCalls) {
  const api = await request.newContext({ proxy: proxyConfig() });
  await ctx.exposeFunction('__nativeHttp', async (o) => {
    const r = await api.fetch(o.url, { method: o.method, headers: o.headers, data: o.data, timeout: o.readTimeout || 60000, failOnStatusCode: false });
    const buf = await r.body();
    const ct = r.headers()['content-type'] || '';
    let data;
    if (ct.includes('application/json')) { try { data = JSON.parse(buf.toString()); } catch (e) { data = buf.toString(); } }
    else if (o.responseType === 'blob' && r.ok()) data = buf.toString('base64');
    else data = buf.toString();
    return { status: r.status(), headers: r.headers(), data, url: o.url };
  });
  await ctx.exposeFunction('__nativeCall', (name, info) => { nativeCalls.push(name + ':' + info); });
  await ctx.addInitScript(() => {
    window.Capacitor = {
      isNativePlatform: () => true,
      registerPlugin(name) {
        if (name === 'CapacitorHttp') return { request: (o) => window.__nativeHttp(o) };
        if (name === 'ImageTools') return {
          saveImage: (o) => window.__nativeCall('save', o.mimeType + ' ' + o.data.length).then(() => ({ saved: true })),
          shareImage: (o) => window.__nativeCall('share', o.mimeType + ' ' + o.data.length).then(() => ({}))
        };
        if (name === 'App') return { addListener() { return Promise.resolve({ remove() {} }); }, minimizeApp() {} };
        return null;
      }
    };
  });
  return api;
}

module.exports = { serve, proxyConfig, installNativeBridge, WWW };
