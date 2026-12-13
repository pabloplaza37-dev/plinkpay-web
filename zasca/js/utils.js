/**
 * Utilidades compartidas: DOM, tiempo, almacenamiento y red.
 */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Escapa texto para insertarlo en HTML sin riesgo de XSS. */
export function esc(str = '') {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Quita etiquetas HTML y entidades, devolviendo texto plano. */
export function stripHtml(html = '') {
  const doc = new DOMParser().parseFromString(String(html), 'text/html');
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}

/** Recorta un texto por palabras. */
export function truncate(text = '', max = 160) {
  if (text.length <= max) return text;
  return text.slice(0, max).replace(/\s+\S*$/, '') + '…';
}

/** "hace 5 min", "hace 2 h", "ayer"… */
const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
export function timeAgo(date) {
  const d = new Date(date);
  if (isNaN(d)) return '';
  const sec = Math.round((d - Date.now()) / 1000);
  const abs = Math.abs(sec);
  if (abs < 60) return 'ahora mismo';
  if (abs < 3600) return rtf.format(Math.round(sec / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(sec / 3600), 'hour');
  if (abs < 604800) return rtf.format(Math.round(sec / 86400), 'day');
  return d.toLocaleDateString('es', { day: 'numeric', month: 'short' });
}

/** Hash corto y estable para identificar noticias. */
export function hash(str = '') {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** localStorage con JSON y sin romper si está bloqueado. */
export const store = {
  get(key, fallback = null) {
    try {
      const v = localStorage.getItem('zasca:' + key);
      return v == null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem('zasca:' + key, JSON.stringify(value)); } catch { /* lleno o bloqueado */ }
  },
};

/** fetch con tiempo límite. */
export async function fetchTimeout(url, opts = {}, ms = 9000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

export async function fetchJSON(url, opts, ms) {
  const res = await fetchTimeout(url, opts, ms);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Palabras significativas de un texto (para recomendar noticias parecidas). */
const STOP = new Set(('de la el en y a los las del se que por un una con para su al es lo como más mas o pero sus le ya ' +
  'the of and to in a is for on with as at by from it an be this that are was its after over new about').split(' '));
export function keywords(text = '') {
  return new Set(
    text.toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .split(/[^a-z0-9ñ]+/)
      .filter((w) => w.length > 3 && !STOP.has(w)),
  );
}

/** Similitud de Jaccard entre dos conjuntos de palabras. */
export function similarity(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Muestra un aviso breve en pantalla. */
export function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 2600);
}

export const debounce = (fn, ms = 300) => {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
};
