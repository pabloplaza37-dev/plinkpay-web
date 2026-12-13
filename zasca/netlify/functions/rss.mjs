/**
 * Función de Netlify: proxy de feeds RSS.
 * Uso: /api/rss?url=<feed codificado>
 * Solo acepta dominios de la lista para que nadie lo use como proxy abierto.
 */
import { feedHosts } from '../../js/data/feeds.js';

const ALLOWED_HOSTS = [
  'news.google.com',
  ...feedHosts(),        // todos los medios de js/data/feeds.js
  // Añade aquí los dominios de tus CUSTOM_FEEDS de config.js:
];

export default async (req) => {
  const target = new URL(req.url).searchParams.get('url');
  let url;
  try { url = new URL(target); } catch { return new Response('URL no válida', { status: 400 }); }
  if (url.protocol !== 'https:' || !ALLOWED_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith('.' + h))) {
    return new Response('Dominio no permitido', { status: 403 });
  }
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ZASCA-RSS/1.0)' }, redirect: 'follow' });
    const body = await res.text();
    return new Response(body, {
      status: res.status,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        // Caché en la CDN de Netlify: aguanta mucho tráfico sin saturar las fuentes.
        'Cache-Control': 'public, max-age=30, s-maxage=60, stale-while-revalidate=300',
      },
    });
  } catch {
    return new Response('La fuente no responde', { status: 502 });
  }
};
