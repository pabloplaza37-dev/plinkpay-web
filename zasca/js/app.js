/**
 * ============================================================
 *  ZASCA · Aplicación principal
 *  Enrutado (#/…), portada, secciones, buscador, favoritos,
 *  modo lectura, auto-actualización y notificaciones.
 * ============================================================
 */
import { CONFIG } from './config.js';
import { SECTIONS, sectionById, ALL_COUNTRIES, FEATURED_COUNTRIES, countryName, flagUrl } from './data/countries.js';
import { getSection, searchNews, refreshSeconds, providerLabel, heroFirst } from './news.js';
import { detectCountry, renderWeather, renderFootball, renderTrending, trackRead } from './widgets.js';
import { initChat, similarNews } from './chat.js';
import { $, $$, esc, timeAgo, store, toast, debounce } from './utils.js';

/* ------------------------------------------------------------------
 *  ESTADO
 * ------------------------------------------------------------------ */
const state = {
  country: 'ES',
  route: { name: 'home', param: '' },
  registry: new Map(),   // id → noticia (todas las que se han mostrado)
  shown: new Set(),      // ids visibles en la vista actual
  pending: [],           // noticias nuevas aún no mostradas
  lastUpdate: Date.now(),
};
let chat;

/** Todas las noticias cargadas (para el chat y las tendencias). */
const pool = () => [...state.registry.values()].sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

function register(items) {
  items.forEach((n) => state.registry.set(n.id, n));
  return items;
}

/* ------------------------------------------------------------------
 *  TARJETAS
 * ------------------------------------------------------------------ */
const favs = () => store.get('favs', []);
const isFav = (id) => favs().some((f) => f.id === id);

/** Logo del medio (servicio público de favicons) a partir de su web. */
function sourceLogo(n) {
  let domain = '';
  try { domain = new URL(n.sourceUrl || n.url).hostname; } catch { return ''; }
  if (!n.sourceUrl && domain.endsWith('news.google.com')) return '';
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
}

/**
 * Bloque de imagen: foto con carga diferida o, si el feed no trae foto,
 * un fondo con el color de la sección y el logo del medio.
 */
function media(n, eager = false) {
  const s = sectionById(n.section);
  const logo = sourceLogo(n);
  const tilt = parseInt(n.id, 36) % 360; // varía el degradado para que no todas sean iguales
  const ph = `<div class="ph" style="--c:${s.color};--tilt:${tilt}deg">
    ${logo ? `<img class="ph-logo" src="${esc(logo)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}
    <b>${esc(n.source)}</b><span class="ph-icon">${s.icon}</span></div>`;
  if (!n.image) return ph;
  return `<img src="${esc(n.image)}" alt="" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" referrerpolicy="no-referrer"
    onerror="this.outerHTML=this.nextElementSibling.innerHTML"><template>${ph}</template>`;
}

function shareLinks(n) {
  const text = encodeURIComponent(`${n.title} ⚡ vía ZASCA`);
  const url = encodeURIComponent(n.url);
  return `
    <a class="share-wa" href="https://wa.me/?text=${text}%20${url}" target="_blank" rel="noopener" aria-label="Compartir en WhatsApp">WhatsApp</a>
    <a class="share-x" href="https://x.com/intent/post?text=${text}&url=${url}" target="_blank" rel="noopener" aria-label="Compartir en X">X</a>
    <a class="share-tg" href="https://t.me/share/url?url=${url}&text=${text}" target="_blank" rel="noopener" aria-label="Compartir en Telegram">Telegram</a>`;
}

function card(n, variant = '') {
  const s = sectionById(n.section);
  return `
  <article class="card ${variant} ${n.isNew ? 'is-new' : ''}" data-id="${esc(n.id)}">
    <a class="card-media" href="${esc(n.url)}" target="_blank" rel="noopener" data-action="read-source" tabindex="-1" aria-hidden="true">${media(n, variant === 'hero')}</a>
    <div class="card-body">
      <a class="tag" href="#/seccion/${s.id}" style="--c:${s.color}">${s.icon} ${esc(s.name)}</a>
      <h3 class="card-title"><a href="${esc(n.url)}" target="_blank" rel="noopener" data-action="read-source">${esc(n.title)}</a></h3>
      ${n.summary ? `<p class="card-summary">${esc(n.summary)}</p>` : ''}
      <div class="card-meta"><span class="src">${esc(n.source)}</span><span>·</span><time datetime="${esc(n.publishedAt)}">${timeAgo(n.publishedAt)}</time></div>
      <div class="card-actions">
        <a class="btn btn-read" href="${esc(n.url)}" target="_blank" rel="noopener" data-action="read-source">Leer en la fuente ↗</a>
        <button class="icon-btn" data-action="fav" aria-pressed="${isFav(n.id)}" aria-label="Guardar en favoritos" title="Favoritos">${isFav(n.id) ? '★' : '☆'}</button>
        <button class="icon-btn" data-action="reader" aria-label="Modo lectura" title="Modo lectura">📖</button>
        <button class="icon-btn" data-action="ask" aria-label="Preguntar a ZASCA" title="Pregúntale a ZASCA">💬</button>
        <div class="share">
          <button class="icon-btn" data-action="share" aria-haspopup="true" aria-label="Compartir" title="Compartir">⤴</button>
          <div class="share-menu" role="menu">${shareLinks(n)}</div>
        </div>
      </div>
    </div>
  </article>`;
}

const skeletons = (n) => Array.from({ length: n }, () => '<div class="card skeleton"><div class="card-media"></div><div class="card-body"><i></i><i></i><i></i></div></div>').join('');

/* ------------------------------------------------------------------
 *  AVISOS DE ESTADO (si la API falla)
 * ------------------------------------------------------------------ */
function notice(status) {
  const el = $('#notice');
  const msg = {
    cache: '📡 No hemos podido conectar con las fuentes. Te mostramos las últimas noticias guardadas y lo reintentamos solos.',
    fallback: '😅 Las fuentes de noticias no responden ahora mismo. Mientras lo arreglamos, aquí tienes accesos directos a medios de referencia.',
  }[status];
  el.hidden = !msg;
  if (msg) el.innerHTML = `${msg} <button class="link-btn" type="button" data-action="retry">Reintentar</button>`;
}

/* ------------------------------------------------------------------
 *  VISTAS
 * ------------------------------------------------------------------ */
const view = () => $('#view');

function setMeta(title, desc) {
  document.title = title ? `${title} · ZASCA` : 'ZASCA · Lo que pasa, al momento';
  $('meta[name="description"]').setAttribute('content', desc ||
    'ZASCA: noticias de última hora de tu país. Deportes, fútbol, tecnología, videojuegos, economía y más, al momento.');
}

/** Portada: destacada gigante + secciones. */
async function renderHome() {
  setMeta('', '');
  state.shown.clear();
  view().innerHTML = `
    <section class="hero-wrap" id="hero">${skeletons(1)}</section>
    <section class="block">
      <header class="block-head"><h2>⚡ Última hora</h2><span class="block-src" id="src-label"></span></header>
      <div class="grid" id="latest">${skeletons(6)}</div>
    </section>
    ${SECTIONS.filter((s) => s.id !== 'ultima').map((s, i) => `
      ${i === 3 ? '<div class="ad-slot ad-infeed" data-ad="infeed"></div>' : ''}
      <section class="block" data-lazy-section="${s.id}">
        <header class="block-head" style="--c:${s.color}">
          <h2><a href="#/seccion/${s.id}">${s.icon} ${s.name}</a></h2>
          <a class="more" href="#/seccion/${s.id}">Ver más →</a>
        </header>
        <div class="grid grid-4">${skeletons(4)}</div>
      </section>`).join('')}`;

  const { items, status } = await getSection(state.country, 'ultima');
  notice(status);
  register(items);
  items.forEach((n) => state.shown.add(n.id));
  const [hero, ...rest] = items;
  $('#hero').innerHTML = hero ? card(hero, 'hero') : '';
  $('#latest').innerHTML = rest.slice(0, 9).map((n) => card(n)).join('');
  $('#src-label').textContent = providerLabel(state.country);
  updateTicker(items);
  renderTrending(pool(), trackRead);
  lazySections();
  fillAds();
}

/** Carga las secciones de la portada cuando se acercan a la pantalla. */
function lazySections() {
  const io = new IntersectionObserver((entries) => {
    entries.forEach(async (e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      const id = e.target.dataset.lazySection;
      const { items } = await getSection(state.country, id);
      register(items);
      const fresh = heroFirst(items.filter((n) => !state.shown.has(n.id))).slice(0, 4);
      fresh.forEach((n) => state.shown.add(n.id));
      e.target.querySelector('.grid').innerHTML = fresh.map((n) => card(n)).join('') || '<p class="muted">Sin noticias en esta sección ahora mismo.</p>';
      renderTrending(pool(), trackRead);
    });
  }, { rootMargin: '400px' });
  $$('[data-lazy-section]').forEach((el) => io.observe(el));
}

/** Página de una sección. */
async function renderSection(id) {
  const s = sectionById(id);
  setMeta(s.name, `Noticias de ${s.name.toLowerCase()} al momento en ZASCA.`);
  state.shown.clear();
  view().innerHTML = `
    <header class="page-head" style="--c:${s.color}"><h1>${s.icon} ${s.name}</h1><span class="block-src" id="src-label"></span></header>
    <section class="hero-wrap" id="hero">${skeletons(1)}</section>
    <div class="grid" id="list">${skeletons(9)}</div>`;
  const { items, status } = await getSection(state.country, s.id);
  notice(status);
  register(items);
  items.forEach((n) => state.shown.add(n.id));
  const [hero, ...rest] = items;
  $('#hero').innerHTML = hero ? card(hero, 'hero') : '';
  $('#list').innerHTML = rest.map((n, i) => (i === 6 ? '<div class="ad-slot ad-infeed" data-ad="infeed"></div>' : '') + card(n)).join('');
  $('#src-label').textContent = providerLabel(state.country);
  renderTrending(pool(), trackRead);
  fillAds();
}

/** Buscador con filtros por sección, país y fecha. */
function renderSearch(initial = '') {
  setMeta('Buscar', 'Busca noticias por tema, sección, país y fecha.');
  const countryOptions = ['WW', ...ALL_COUNTRIES]
    .map((c) => ({ c, name: countryName(c) }))
    .sort((a, b) => (a.c === 'WW' ? -1 : b.c === 'WW' ? 1 : a.name.localeCompare(b.name, 'es')))
    .map(({ c, name }) => `<option value="${c}" ${c === state.country ? 'selected' : ''}>${esc(name)}</option>`).join('');
  view().innerHTML = `
    <header class="page-head"><h1>🔍 Buscar noticias</h1></header>
    <form class="search-form" id="search-form" role="search">
      <input type="search" name="q" placeholder="¿Qué buscas? Ej.: Champions, inteligencia artificial…" value="${esc(initial)}" required autocomplete="off" aria-label="Texto a buscar">
      <div class="filters">
        <label>Sección<select name="section">${SECTIONS.map((s) => `<option value="${s.id}">${s.icon} ${s.name}</option>`).join('')}</select></label>
        <label>País<select name="country">${countryOptions}</select></label>
        <label>Fecha<select name="range">
          <option value="">Cualquier fecha</option><option value="1h">Última hora</option>
          <option value="24h">Últimas 24 h</option><option value="7d">Última semana</option><option value="30d">Último mes</option>
        </select></label>
        <button class="btn btn-primary" type="submit">Buscar</button>
      </div>
    </form>
    <div class="grid" id="results"></div>`;

  const form = $('#search-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    history.replaceState(null, '', `#/buscar/${encodeURIComponent(f.q)}`);
    $('#results').innerHTML = skeletons(6);
    const items = register(await searchNews(f));
    $('#results').innerHTML = items.length
      ? `<p class="results-count">${items.length} resultados</p>` + items.map((n) => card(n)).join('')
      : '<p class="empty">No hemos encontrado noticias con esos filtros. Prueba con otras palabras o amplía la fecha.</p>';
  });
  if (initial) form.requestSubmit();
  else form.q.focus();
}

/** Noticias guardadas en el navegador. */
function renderFavorites() {
  setMeta('Favoritos', 'Tus noticias guardadas.');
  const list = favs();
  register(list);
  view().innerHTML = `
    <header class="page-head"><h1>★ Tus favoritos</h1></header>
    <div class="grid">${list.length ? list.map((n) => card(n)).join('')
      : '<p class="empty">Aún no has guardado noticias. Pulsa ☆ en cualquier noticia para tenerla aquí.</p>'}</div>`;
}

/* ------------------------------------------------------------------
 *  ENRUTADO
 * ------------------------------------------------------------------ */
function parseRoute() {
  const [, name = '', param = ''] = location.hash.split('/');
  return { name: name || 'home', param: decodeURIComponent(param) };
}

async function router() {
  state.route = parseRoute();
  state.pending = [];
  hidePill();
  const { name, param } = state.route;
  $$('[data-nav]').forEach((a) => a.classList.toggle('active',
    a.dataset.nav === (name === 'seccion' ? param : name)));
  closeSheets();
  window.scrollTo({ top: 0 });
  // La cinta de última hora se rellena en cualquier página.
  if (name !== 'home') getSection(state.country, 'ultima').then(({ items }) => { register(items); updateTicker(items); });
  if (name === 'seccion') await renderSection(param);
  else if (name === 'buscar') renderSearch(param);
  else if (name === 'favoritos') renderFavorites();
  else await renderHome();
}

/* ------------------------------------------------------------------
 *  CINTA DE ÚLTIMA HORA
 * ------------------------------------------------------------------ */
function updateTicker(items) {
  const track = $('#ticker-track');
  const html = items.slice(0, 12).map((n) =>
    `<a href="${esc(n.url)}" target="_blank" rel="noopener"><b>${timeAgo(n.publishedAt)}</b> ${esc(n.title)}</a>`).join('<span class="sep">⚡</span>');
  // Duplicado para que el desplazamiento sea continuo.
  track.innerHTML = html + '<span class="sep">⚡</span>' + html;
  track.style.animationDuration = `${Math.max(30, items.slice(0, 12).length * 7)}s`;
}

/* ------------------------------------------------------------------
 *  AUTO-ACTUALIZACIÓN + "X noticias nuevas"
 * ------------------------------------------------------------------ */
async function checkForNews() {
  const { name, param } = state.route;
  if (!['home', 'seccion'].includes(name)) return;
  const sectionId = name === 'seccion' ? param : 'ultima';
  const { items, status } = await getSection(state.country, sectionId, { force: true });
  if (status !== 'live') return;
  notice('live');
  state.lastUpdate = Date.now();
  if (sectionId === 'ultima') updateTicker(items);

  const fresh = items.filter((n) => !state.shown.has(n.id) && !state.pending.some((p) => p.id === n.id));
  if (!fresh.length) return;
  register(fresh);
  state.pending.unshift(...fresh);
  showPill(state.pending.length);
  if (sectionId === 'ultima') notifyBreaking(fresh[0]);
}

function showPill(n) {
  const pill = $('#new-pill');
  pill.textContent = `⬆ ${n} ${n === 1 ? 'noticia nueva' : 'noticias nuevas'}`;
  pill.hidden = false;
  document.title = `(${n}) ` + document.title.replace(/^\(\d+\) /, '');
}
function hidePill() {
  $('#new-pill').hidden = true;
  document.title = document.title.replace(/^\(\d+\) /, '');
}

/** Muestra las noticias pendientes arriba del todo. */
function showPending() {
  const list = state.route.name === 'seccion' ? $('#list') : $('#latest');
  if (!list || !state.pending.length) return hidePill();
  const items = state.pending.splice(0);
  items.forEach((n) => { state.shown.add(n.id); n.isNew = true; });
  // La más reciente pasa a ser la destacada.
  const heroCard = $('#hero .card');
  const oldHero = heroCard && state.registry.get(heroCard.dataset.id);
  const [newHero, ...others] = items;
  $('#hero').innerHTML = card(newHero, 'hero');
  list.insertAdjacentHTML('afterbegin', [...others, oldHero].filter(Boolean).map((n) => card(n)).join(''));
  items.forEach((n) => { n.isNew = false; });
  hidePill();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function startLiveClock() {
  let timer;
  const schedule = () => {
    clearInterval(timer);
    timer = setInterval(checkForNews, refreshSeconds() * 1000);
  };
  schedule();
  // Texto "actualizado hace X s".
  setInterval(() => {
    const s = Math.round((Date.now() - state.lastUpdate) / 1000);
    $('#last-update').textContent = s < 60 ? `hace ${s} s` : `hace ${Math.round(s / 60)} min`;
    $$('time[datetime]').forEach((t) => { t.textContent = timeAgo(t.getAttribute('datetime')); });
  }, 15000);
  // Al volver a la pestaña, mirar si hay novedades.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForNews(); });
}

/* ------------------------------------------------------------------
 *  NOTIFICACIONES DE ÚLTIMA HORA (opcionales)
 * ------------------------------------------------------------------ */
let swReg = null;

async function toggleNotifications() {
  if (!('Notification' in window)) return toast('Tu navegador no admite notificaciones.');
  if (store.get('notify')) {
    store.set('notify', false);
    syncBell();
    return toast('Notificaciones desactivadas.');
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return toast('Necesitamos tu permiso para avisarte. 🙏');
  store.set('notify', true);
  syncBell();
  toast('🔔 Te avisaremos de la última hora.');
}

function syncBell() {
  const on = store.get('notify') && window.Notification?.permission === 'granted';
  $$('[data-action="notify"]').forEach((b) => {
    b.setAttribute('aria-pressed', String(!!on));
    b.title = on ? 'Notificaciones activadas' : 'Activar notificaciones de última hora';
  });
}

function notifyBreaking(n) {
  if (!n || !store.get('notify') || Notification.permission !== 'granted' || !document.hidden) return;
  const opts = { body: `${n.source} · ${n.summary || ''}`.slice(0, 140), icon: 'img/icon-192.png', badge: 'img/icon-192.png', tag: 'zasca-breaking', data: { url: n.url } };
  if (swReg) swReg.showNotification(`⚡ ${n.title}`, opts);
  else new Notification(`⚡ ${n.title}`, opts);
}

/* ------------------------------------------------------------------
 *  MODO LECTURA
 * ------------------------------------------------------------------ */
function openReader(n) {
  const s = sectionById(n.section);
  const recs = similarNews(n, 3);
  const dlg = $('#reader');
  $('#reader-content').innerHTML = `
    <span class="tag" style="--c:${s.color}">${s.icon} ${s.name}</span>
    <h1>${esc(n.title)}</h1>
    <p class="reader-meta"><b>${esc(n.source)}</b> · ${timeAgo(n.publishedAt)}</p>
    ${n.image ? `<figure class="reader-img">${media(n, true)}</figure>` : ''}
    ${n.summary ? `<p class="reader-summary">${esc(n.summary)}</p>` : ''}
    ${n.related?.length ? `<h2>Otros medios lo cuentan así</h2><ul class="reader-related">${n.related.map((r) =>
      `<li><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}</a> <small>${esc(r.source)}</small></li>`).join('')}</ul>` : ''}
    <a class="btn btn-primary btn-big" href="${esc(n.url)}" target="_blank" rel="noopener">Leer la noticia completa en ${esc(n.source)} ↗</a>
    <div class="reader-share"><span>Compartir:</span>${shareLinks(n)}</div>
    ${recs.length ? `<h2>Te puede interesar</h2><div class="reader-recs">${recs.map((r) =>
      `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}<small>${esc(r.source)} · ${timeAgo(r.publishedAt)}</small></a>`).join('')}</div>` : ''}
    <p class="tiny muted">ZASCA solo muestra el titular y un resumen. El contenido pertenece a ${esc(n.source)}.</p>`;
  dlg.showModal();
  document.body.classList.add('reading');
}

/** Bandera en emoji (respaldo si no carga la imagen). */
const flagEmoji = (c) => (c === 'WW' ? '🌍' : String.fromCodePoint(...[...c].map((l) => 127397 + l.charCodeAt(0))));

/* ------------------------------------------------------------------
 *  SELECTOR DE PAÍS
 * ------------------------------------------------------------------ */
function renderCountryList(filter = '') {
  const f = filter.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const norm = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const item = (c) => `
    <button class="country ${c === state.country ? 'active' : ''}" data-country="${c}" type="button">
      <img src="${flagUrl(c)}" alt="" width="28" height="20" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('i'),{className:'flag-emoji',textContent:'${flagEmoji(c)}'}))"> <span>${esc(countryName(c))}</span>
    </button>`;
  const all = ALL_COUNTRIES.filter((c) => !f || norm(countryName(c)).includes(f) || c.toLowerCase() === f)
    .sort((a, b) => countryName(a).localeCompare(countryName(b), 'es'));
  $('#country-list').innerHTML = f
    ? (all.length ? `<div class="country-grid">${all.map(item).join('')}</div>` : '<p class="muted">Ningún país coincide.</p>')
    : `<h3>Destacados</h3><div class="country-grid">${FEATURED_COUNTRIES.map(item).join('')}</div>
       <h3>Todos los países</h3><div class="country-grid">${all.map(item).join('')}</div>`;
}

function setCountry(code, save = true) {
  state.country = code;
  if (save) store.set('country', code);
  $$('.country-current').forEach((el) => {
    el.innerHTML = `<img src="${flagUrl(code)}" alt="" width="24" height="17" onerror="this.replaceWith(Object.assign(document.createElement('i'),{className:'flag-emoji',textContent:'${flagEmoji(code)}'}))"> <span>${esc(countryName(code))}</span>`;
  });
  $$('.tab-world').forEach((t) => t.classList.toggle('active', code === 'WW'));
}

/* ------------------------------------------------------------------
 *  PUBLICIDAD (AdSense) — huecos discretos y con tamaño reservado
 * ------------------------------------------------------------------ */
let adsLoaded = false;
function fillAds() {
  const client = CONFIG.ADSENSE_CLIENT;
  $$('.ad-slot:not([data-filled])').forEach((slot) => {
    slot.dataset.filled = '1';
    const slotId = CONFIG.ADSENSE_SLOTS[slot.dataset.ad];
    if (!client || !slotId) {
      slot.innerHTML = '<span>Publicidad</span>';
      return;
    }
    slot.innerHTML = `<span>Publicidad</span><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(client)}" data-ad-slot="${esc(slotId)}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
    if (!adsLoaded) {
      adsLoaded = true;
      const s = document.createElement('script');
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
      document.head.appendChild(s);
    }
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  });
}

/* ------------------------------------------------------------------
 *  MENÚS Y EVENTOS
 * ------------------------------------------------------------------ */
function closeSheets() {
  $$('.sheet.open').forEach((s) => s.classList.remove('open'));
  $$('.share.open').forEach((s) => s.classList.remove('open'));
}

function toggleFav(n, btn) {
  let list = favs();
  if (list.some((f) => f.id === n.id)) {
    list = list.filter((f) => f.id !== n.id);
    toast('Quitada de favoritos');
  } else {
    list.unshift({ ...n, isNew: false });
    toast('★ Guardada en favoritos');
  }
  store.set('favs', list.slice(0, 200));
  $$(`.card[data-id="${CSS.escape(n.id)}"] [data-action="fav"]`).forEach((b) => {
    const on = isFav(n.id);
    b.textContent = on ? '★' : '☆';
    b.setAttribute('aria-pressed', String(on));
  });
  if (state.route.name === 'favoritos' && btn) renderFavorites();
}

function bindEvents() {
  // Acciones de las tarjetas (delegación de eventos).
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) {
      if (!e.target.closest('.share')) $$('.share.open').forEach((s) => s.classList.remove('open'));
      return;
    }
    const id = el.closest('[data-id]')?.dataset.id;
    const n = id && state.registry.get(id);
    switch (el.dataset.action) {
      case 'read-source': if (n) trackRead(n); break;
      case 'fav': if (n) toggleFav(n, el); break;
      case 'reader': if (n) openReader(n); break;
      case 'ask': if (n) chat.askAbout(n); break;
      case 'share': {
        const box = el.closest('.share');
        const open = !box.classList.contains('open');
        $$('.share.open').forEach((s) => s.classList.remove('open'));
        box.classList.toggle('open', open);
        break;
      }
      case 'retry': router(); break;
      case 'notify': toggleNotifications(); break;
      case 'theme': {
        const t = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
        document.documentElement.dataset.theme = t;
        store.set('theme', t);
        break;
      }
      case 'countries':
        renderCountryList();
        $('#countries').showModal();
        $('#country-search').value = '';
        break;
      case 'sections': $('#sections-sheet').classList.toggle('open'); break;
      case 'world': setCountry('WW'); router(); break;
      default: break;
    }
  });

  $('#country-search').addEventListener('input', debounce((e) => renderCountryList(e.target.value), 150));
  $('#country-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-country]');
    if (!b) return;
    setCountry(b.dataset.country);
    $('#countries').close();
    toast(`Noticias de ${countryName(b.dataset.country)}`);
    router();
  });
  $$('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
  $('#reader').addEventListener('close', () => document.body.classList.remove('reading'));
  $$('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

  $('#new-pill').addEventListener('click', showPending);
  window.addEventListener('hashchange', router);
}

/* ------------------------------------------------------------------
 *  ARRANQUE
 * ------------------------------------------------------------------ */
async function init() {
  // Navegación por secciones (barra superior y menú del móvil).
  const navHtml = SECTIONS.map((s) => `<a href="#/seccion/${s.id}" data-nav="${s.id}">${s.icon} ${s.name}</a>`).join('');
  $('#section-nav').innerHTML = `<a href="#/" data-nav="home">Portada</a>${navHtml}`;
  $('#sections-sheet-list').innerHTML = navHtml;

  bindEvents();
  chat = initChat(pool);
  syncBell();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then((r) => { swReg = r; }).catch(() => {});
  }

  setCountry(store.get('country') || 'ES', false);
  setCountry(await detectCountry(), false);
  await router();
  startLiveClock();

  // Widgets laterales.
  renderWeather();
  renderFootball();
  setInterval(renderFootball, CONFIG.FOOTBALL.REFRESH_SECONDS * 1000);
}

init();
