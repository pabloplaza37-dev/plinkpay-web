/**
 * ============================================================
 *  MOTOR DE NOTICIAS
 *  Obtiene noticias de GNews, NewsData o feeds RSS públicos,
 *  las normaliza a un formato común, las guarda en caché y,
 *  si todo falla, devuelve noticias de reserva.
 *
 *  Formato de una noticia:
 *  { id, title, summary, source, url, image, section,
 *    publishedAt, related: [{title, source, url}] }
 *
 *  Solo se guardan titular, resumen breve y enlace: el
 *  artículo completo se lee siempre en la web del medio.
 * ============================================================
 */
import { CONFIG } from './config.js';
import { googleEdition, sectionById, sectionTerm, countryName } from './data/countries.js';
import { FALLBACK } from './data/fallback.js';
import { fetchTimeout, fetchJSON, stripHtml, truncate, hash, store } from './utils.js';

/** Palabras para buscar secciones "topic" en países sin edición propia. */
const TOPIC_TERMS = {
  deportes: { es: 'deportes', en: 'sports', fr: 'sport', pt: 'desporto', de: 'Sport', it: 'sport', ar: 'رياضة', ru: 'спорт', nl: 'sport' },
  tecnologia: { es: 'tecnología', en: 'technology', fr: 'technologie', pt: 'tecnologia', de: 'Technologie', it: 'tecnologia', ar: 'تكنولوجيا', ru: 'технологии', nl: 'technologie' },
  entretenimiento: { es: 'espectáculos', en: 'entertainment', fr: 'culture', pt: 'entretenimento', de: 'Unterhaltung', it: 'spettacolo', ar: 'فن', ru: 'шоу-бизнес', nl: 'entertainment' },
  economia: { es: 'economía', en: 'economy', fr: 'économie', pt: 'economia', de: 'Wirtschaft', it: 'economia', ar: 'اقتصاد', ru: 'экономика', nl: 'economie' },
  ciencia: { es: 'ciencia', en: 'science', fr: 'science', pt: 'ciência', de: 'Wissenschaft', it: 'scienza', ar: 'علوم', ru: 'наука', nl: 'wetenschap' },
  mundo: { es: 'internacional', en: 'world', fr: 'international', pt: 'internacional', de: 'international', it: 'esteri', ar: 'العالم', ru: 'мир', nl: 'buitenland' },
};

const RANGE_OPERATOR = { '1h': 'when:1h', '24h': 'when:1d', '7d': 'when:7d', '30d': 'when:30d' };
const RANGE_MS = { '1h': 36e5, '24h': 864e5, '7d': 6048e5, '30d': 2592e6 };

/** Proveedor activo según la configuración y las claves disponibles. */
export function activeProvider() {
  const p = CONFIG.NEWS_PROVIDER;
  if (p === 'gnews' && CONFIG.GNEWS_API_KEY) return 'gnews';
  if (p === 'newsdata' && CONFIG.NEWSDATA_API_KEY) return 'newsdata';
  if (p === 'auto') {
    if (CONFIG.GNEWS_API_KEY) return 'gnews';
    if (CONFIG.NEWSDATA_API_KEY) return 'newsdata';
  }
  return 'rss';
}

/** Intervalo de refresco adecuado al proveedor (en segundos). */
export function refreshSeconds() {
  return activeProvider() === 'rss' ? CONFIG.REFRESH_SECONDS : CONFIG.API_REFRESH_SECONDS;
}

/* ------------------------------------------------------------------
 *  RSS
 * ------------------------------------------------------------------ */

/** Índice del último proxy que funcionó (para probarlo primero). */
let goodProxy = Number(sessionStorage.getItem('zasca:proxy') || 0);

/** Descarga un feed RSS a través de la cadena de proxies CORS. */
async function fetchFeedText(feedUrl) {
  const proxies = CONFIG.RSS_PROXIES;
  const order = [...proxies.keys()];
  order.unshift(...order.splice(goodProxy, 1)); // el bueno primero
  let lastErr;
  for (const i of order) {
    const url = proxies[i].replace('{url}', encodeURIComponent(feedUrl));
    try {
      const res = await fetchTimeout(url, {}, 8000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(text)) throw new Error('No es un feed');
      if (goodProxy !== i) { goodProxy = i; sessionStorage.setItem('zasca:proxy', i); }
      return text;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Sin proxies');
}

/** Primer elemento con alguno de estos nombres (con o sin espacio de nombres). */
function pick(node, ...names) {
  for (const n of names) {
    const el = node.getElementsByTagName(n)[0];
    if (el) return el;
  }
  return null;
}

/** Busca una imagen en un <item> RSS/Atom. */
function findImage(node, descHtml) {
  const media = pick(node, 'media:content', 'media:thumbnail');
  if (media?.getAttribute('url')) return media.getAttribute('url');
  const enc = pick(node, 'enclosure');
  if (enc && /image/.test(enc.getAttribute('type') || 'image')) return enc.getAttribute('url') || '';
  const m = /<img[^>]+src=["']([^"']+)/i.exec(descHtml || '');
  return m ? m[1] : '';
}

/** Convierte el texto de un feed en noticias normalizadas. */
export function parseFeed(xmlText, section) {
  const xml = new DOMParser().parseFromString(xmlText, 'text/xml');
  const nodes = [...xml.querySelectorAll('item, entry')];
  const feedTitle = stripHtml(pick(xml.documentElement, 'title')?.textContent || '');

  return nodes.map((node) => {
    const linkEl = pick(node, 'link');
    const url = (linkEl?.getAttribute('href') || linkEl?.textContent || '').trim();
    const descHtml = pick(node, 'description', 'summary', 'content:encoded', 'content')?.textContent || '';
    const sourceEl = pick(node, 'source');
    let source = sourceEl?.textContent?.trim() || feedTitle.replace(/ ?[-|].*$/, '');
    const sourceUrl = sourceEl?.getAttribute('url') || '';
    let title = stripHtml(pick(node, 'title')?.textContent || '');

    // Google Noticias añade " - Medio" al titular: lo quitamos.
    if (source && title.endsWith(' - ' + source)) title = title.slice(0, -(source.length + 3));

    // Google Noticias incluye en la descripción otros titulares sobre el mismo tema.
    let related = [];
    let summary = '';
    if (url.includes('news.google.com')) {
      const doc = new DOMParser().parseFromString(descHtml, 'text/html');
      related = [...doc.querySelectorAll('li')].map((li) => ({
        title: li.querySelector('a')?.textContent?.trim() || '',
        url: li.querySelector('a')?.getAttribute('href') || '',
        source: li.querySelector('font')?.textContent?.trim() || '',
      })).filter((r) => r.title && r.title !== title);
      summary = related.length
        ? `También informan: «${related[0].title}» (${related[0].source})`
        : `Noticia publicada por ${source}.`;
    } else {
      summary = truncate(stripHtml(descHtml), 180);
    }

    const date = pick(node, 'pubDate', 'published', 'updated', 'dc:date')?.textContent;
    return {
      id: hash(url || title),
      title,
      summary,
      source: source || 'Fuente',
      sourceUrl,
      url,
      image: findImage(node, descHtml),
      section,
      publishedAt: date ? new Date(date).toISOString() : new Date().toISOString(),
      related: related.slice(0, 3),
    };
  }).filter((n) => n.title && n.url);
}

/** URL del feed de Google Noticias para un país + sección (+ búsqueda opcional). */
export function googleFeedUrl(country, sectionId, { q = '', range = '' } = {}) {
  const ed = googleEdition(country);
  const section = sectionById(sectionId);
  const params = `hl=${ed.hl}&gl=${ed.gl}&ceid=${ed.gl}:${ed.lang}`;
  const lang = ed.hl.slice(0, 2);
  const base = 'https://news.google.com/rss';

  const words = [];
  if (q) words.push(q);
  if (ed.query) words.push(`"${ed.query}"`);
  const term = sectionTerm(section, lang);
  if (term) words.push(term);

  // Portada sin búsqueda: titulares o sección temática.
  if (!words.length && !range) {
    if (sectionId === 'ultima') return ed.world ? `${base}/headlines/section/topic/WORLD?${params}` : `${base}?${params}`;
    return `${base}/headlines/section/topic/${section.topic}?${params}`;
  }

  // Búsqueda: añadimos la sección temática como palabra si hace falta.
  if (section.topic && (q || ed.query || range)) {
    const t = TOPIC_TERMS[sectionId];
    if (t && sectionId !== 'ultima') words.push(t[lang] || t.en);
  }
  words.push(RANGE_OPERATOR[range] || (q ? '' : 'when:2d'));
  return `${base}/search?q=${encodeURIComponent(words.filter(Boolean).join(' '))}&${params}`;
}

async function fetchRss(country, sectionId, opts = {}) {
  const urls = [googleFeedUrl(country, sectionId, opts)];
  if (!opts.q) urls.push(...(CONFIG.CUSTOM_FEEDS?.[country]?.[sectionId] || []));
  const results = await Promise.allSettled(urls.map((u) => fetchFeedText(u)));
  const items = results.flatMap((r) => (r.status === 'fulfilled' ? parseFeed(r.value, sectionId) : []));
  if (!items.length) throw new Error('Los feeds no respondieron');
  return items;
}

/* ------------------------------------------------------------------
 *  APIs: GNews y NewsData
 * ------------------------------------------------------------------ */

async function fetchGNews(country, sectionId, { q = '', range = '' } = {}) {
  const section = sectionById(sectionId);
  const ed = googleEdition(country);
  const p = new URLSearchParams({ lang: ed.hl.slice(0, 2), max: '20', apikey: CONFIG.GNEWS_API_KEY });
  if (country !== 'WW' && !ed.query) p.set('country', country.toLowerCase());
  let endpoint = 'top-headlines';
  const query = [q, ed.query, sectionTerm(section, ed.hl.slice(0, 2))].filter(Boolean).join(' ');
  if (query) { endpoint = 'search'; p.set('q', query); } else p.set('category', section.gnews || 'general');
  if (range) p.set('from', new Date(Date.now() - RANGE_MS[range]).toISOString().slice(0, 19) + 'Z');

  const data = await fetchJSON(`https://gnews.io/api/v4/${endpoint}?${p}`);
  if (!data.articles) throw new Error(data.errors?.[0] || 'GNews sin datos');
  return data.articles.map((a) => ({
    id: hash(a.url),
    title: a.title,
    summary: truncate(a.description || '', 180),
    source: a.source?.name || 'Fuente',
    sourceUrl: a.source?.url || '',
    url: a.url,
    image: a.image || '',
    section: sectionId,
    publishedAt: a.publishedAt,
    related: [],
  }));
}

async function fetchNewsData(country, sectionId, { q = '' } = {}) {
  const section = sectionById(sectionId);
  const ed = googleEdition(country);
  const p = new URLSearchParams({ apikey: CONFIG.NEWSDATA_API_KEY, language: ed.hl.slice(0, 2) });
  if (country !== 'WW' && !ed.query) p.set('country', country.toLowerCase());
  const query = [q, ed.query, sectionTerm(section, ed.hl.slice(0, 2))].filter(Boolean).join(' ');
  if (query) p.set('q', query);
  else if (section.newsdata) p.set('category', section.newsdata);

  const data = await fetchJSON(`https://newsdata.io/api/1/latest?${p}`);
  if (data.status !== 'success') throw new Error(data.results?.message || 'NewsData sin datos');
  return data.results.map((a) => ({
    id: hash(a.link),
    title: a.title,
    summary: truncate(a.description || '', 180),
    source: a.source_name || a.source_id || 'Fuente',
    sourceUrl: a.source_url || '',
    url: a.link,
    image: a.image_url || '',
    section: sectionId,
    // NewsData da la fecha en UTC sin zona: "2026-12-13 10:00:00"
    publishedAt: a.pubDate ? new Date(a.pubDate.replace(' ', 'T') + 'Z').toISOString() : new Date().toISOString(),
    related: [],
  }));
}

/* ------------------------------------------------------------------
 *  API pública del módulo
 * ------------------------------------------------------------------ */

/** Quita duplicados (mismo titular) y ordena de más nueva a más antigua. */
function tidy(items) {
  const seen = new Set();
  return items
    .filter((n) => {
      const key = n.title.toLowerCase().replace(/\W+/g, '').slice(0, 60);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
}

async function fetchFrom(provider, country, sectionId, opts) {
  if (provider === 'gnews') return fetchGNews(country, sectionId, opts);
  if (provider === 'newsdata') return fetchNewsData(country, sectionId, opts);
  return fetchRss(country, sectionId, opts);
}

/** Caché en memoria: clave → { t, items } */
const memory = new Map();

/**
 * Noticias de una sección para un país.
 * @returns {Promise<{items: object[], status: 'live'|'cache'|'fallback'}>}
 *   live: recién descargadas · cache: guardadas de antes · fallback: reserva
 */
export async function getSection(country, sectionId, { force = false } = {}) {
  const provider = activeProvider();
  const key = `news:${provider}:${country}:${sectionId}`;
  const ttl = refreshSeconds() * 1000 * 0.9;
  const mem = memory.get(key);
  if (!force && mem && Date.now() - mem.t < ttl) return { items: mem.items, status: 'live' };

  // Con APIs de cupo limitado, aprovechamos la caché del navegador entre visitas.
  if (!force && provider !== 'rss') {
    const saved = store.get(key);
    if (saved && Date.now() - saved.t < ttl) {
      memory.set(key, saved);
      return { items: saved.items, status: 'live' };
    }
  }

  try {
    let items;
    try {
      items = await fetchFrom(provider, country, sectionId);
    } catch (e) {
      if (provider === 'rss') throw e;
      console.warn(`[ZASCA] ${provider} falló, probando RSS:`, e.message);
      items = await fetchRss(country, sectionId);
    }
    items = tidy(items).slice(0, 40);
    const entry = { t: Date.now(), items };
    memory.set(key, entry);
    store.set(key, { t: entry.t, items: items.slice(0, 30) });
    return { items, status: 'live' };
  } catch (e) {
    console.warn('[ZASCA] Sin conexión con las fuentes:', e.message);
    const saved = store.get(key) || store.get(`news:rss:${country}:${sectionId}`);
    if (saved?.items?.length) return { items: saved.items, status: 'cache' };
    return { items: FALLBACK[sectionId] || FALLBACK.ultima, status: 'fallback' };
  }
}

/**
 * Búsqueda con filtros.
 * @param {{q:string, section:string, country:string, range:''|'1h'|'24h'|'7d'|'30d'}} f
 */
export async function searchNews({ q, section = 'ultima', country = 'WW', range = '' }) {
  const opts = { q: q.trim(), range };
  let items;
  try {
    items = await fetchFrom(activeProvider(), country, section, opts);
  } catch {
    items = activeProvider() === 'rss' ? [] : await fetchRss(country, section, opts).catch(() => []);
  }
  if (range) {
    const min = Date.now() - RANGE_MS[range];
    items = items.filter((n) => new Date(n.publishedAt) >= min);
  }
  return tidy(items);
}

/** Texto para indicar de dónde salen las noticias. */
export function providerLabel(country) {
  const p = activeProvider();
  const where = countryName(country);
  if (p === 'gnews') return `GNews · ${where}`;
  if (p === 'newsdata') return `NewsData · ${where}`;
  return `RSS de medios vía Google Noticias · ${where}`;
}
