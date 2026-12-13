/**
 * Widgets: detección de país, tiempo, fútbol en directo y tendencias.
 */
import { CONFIG } from './config.js';
import { ALL_COUNTRIES } from './data/countries.js';
import { $, esc, fetchJSON, store, timeAgo } from './utils.js';

/* ------------------------------------------------------------------
 *  UBICACIÓN Y PAÍS
 * ------------------------------------------------------------------ */

/** Geolocalización aproximada por IP (servicios gratuitos, sin clave). */
let geoPromise;
export function ipGeo() {
  if (!geoPromise) {
    geoPromise = (async () => {
      const cached = store.get('geo');
      if (cached && Date.now() - cached.t < 6 * 36e5) return cached;
      const services = [
        async () => {
          const d = await fetchJSON('https://get.geojs.io/v1/ip/geo.json', {}, 3500);
          return { country: d.country_code, city: d.city, lat: +d.latitude, lon: +d.longitude };
        },
        async () => {
          const d = await fetchJSON('https://ipapi.co/json/', {}, 3500);
          return { country: d.country_code, city: d.city, lat: d.latitude, lon: d.longitude };
        },
      ];
      for (const s of services) {
        try {
          const g = await s();
          if (g.country) {
            const geo = { ...g, t: Date.now() };
            store.set('geo', geo);
            return geo;
          }
        } catch { /* probamos el siguiente */ }
      }
      return null;
    })();
  }
  return geoPromise;
}

/**
 * País del usuario: elección guardada → IP → idioma del navegador → España.
 */
export async function detectCountry() {
  const saved = store.get('country');
  if (saved) return saved;
  // No hacemos esperar más de 2,5 s: si la IP tarda, usamos el idioma.
  const geo = await Promise.race([ipGeo(), new Promise((r) => setTimeout(() => r(null), 2500))]);
  if (geo?.country && ALL_COUNTRIES.includes(geo.country.toUpperCase())) return geo.country.toUpperCase();
  for (const lang of navigator.languages || [navigator.language]) {
    const region = lang.split('-')[1]?.toUpperCase();
    if (region && ALL_COUNTRIES.includes(region)) return region;
  }
  return 'ES';
}

/* ------------------------------------------------------------------
 *  TIEMPO (Open-Meteo, gratis y sin clave)
 * ------------------------------------------------------------------ */

const WEATHER_CODES = {
  0: ['☀️', 'Despejado'], 1: ['🌤️', 'Casi despejado'], 2: ['⛅', 'Parcialmente nuboso'], 3: ['☁️', 'Nublado'],
  45: ['🌫️', 'Niebla'], 48: ['🌫️', 'Niebla'], 51: ['🌦️', 'Llovizna'], 53: ['🌦️', 'Llovizna'], 55: ['🌦️', 'Llovizna'],
  61: ['🌧️', 'Lluvia débil'], 63: ['🌧️', 'Lluvia'], 65: ['🌧️', 'Lluvia fuerte'], 66: ['🌧️', 'Lluvia helada'],
  71: ['🌨️', 'Nieve débil'], 73: ['🌨️', 'Nieve'], 75: ['❄️', 'Nevada fuerte'], 77: ['🌨️', 'Granizo fino'],
  80: ['🌦️', 'Chubascos'], 81: ['🌧️', 'Chubascos'], 82: ['⛈️', 'Chubascos fuertes'],
  85: ['🌨️', 'Chubascos de nieve'], 86: ['🌨️', 'Chubascos de nieve'], 95: ['⛈️', 'Tormenta'], 96: ['⛈️', 'Tormenta con granizo'], 99: ['⛈️', 'Tormenta con granizo'],
};

export async function renderWeather(precise = false) {
  const box = $('#weather');
  if (!box) return;
  try {
    let loc = await ipGeo();
    if (precise) {
      const pos = await new Promise((ok, ko) => navigator.geolocation.getCurrentPosition(ok, ko, { timeout: 8000 }));
      loc = { ...loc, lat: pos.coords.latitude, lon: pos.coords.longitude, city: 'Tu ubicación' };
    }
    if (!loc?.lat) throw new Error('sin ubicación');
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}` +
      '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m' +
      '&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1';
    const d = await fetchJSON(url, {}, 6000);
    const [icon, label] = WEATHER_CODES[d.current.weather_code] || ['🌡️', ''];
    box.innerHTML = `
      <div class="weather-main">
        <span class="weather-icon" aria-hidden="true">${icon}</span>
        <span class="weather-temp">${Math.round(d.current.temperature_2m)}°</span>
        <div>
          <strong>${esc(loc.city || 'Tu zona')}</strong>
          <small>${label} · Sensación ${Math.round(d.current.apparent_temperature)}°</small>
        </div>
      </div>
      <div class="weather-meta">
        <span>↑ ${Math.round(d.daily.temperature_2m_max[0])}°</span>
        <span>↓ ${Math.round(d.daily.temperature_2m_min[0])}°</span>
        <span>💨 ${Math.round(d.current.wind_speed_10m)} km/h</span>
        ${precise ? '' : '<button class="link-btn" id="weather-precise" type="button">📍 Usar mi ubicación</button>'}
      </div>`;
  } catch {
    box.innerHTML = `<p class="muted">No hemos podido cargar el tiempo.</p>
      <button class="link-btn" id="weather-precise" type="button">📍 Usar mi ubicación</button>`;
  }
  $('#weather-precise')?.addEventListener('click', () => renderWeather(true));
}

/* ------------------------------------------------------------------
 *  FÚTBOL EN DIRECTO
 * ------------------------------------------------------------------ */

const today = () => new Date().toISOString().slice(0, 10);

async function apiFootball() {
  const headers = { 'x-apisports-key': CONFIG.FOOTBALL.API_KEY };
  let d = await fetchJSON('https://v3.football.api-sports.io/fixtures?live=all', { headers });
  let list = d.response || [];
  if (!list.length) {
    d = await fetchJSON(`https://v3.football.api-sports.io/fixtures?date=${today()}`, { headers });
    list = d.response || [];
  }
  return list.map((f) => ({
    league: f.league.name,
    home: f.teams.home.name,
    away: f.teams.away.name,
    hs: f.goals.home,
    as: f.goals.away,
    status: f.fixture.status.short,
    minute: f.fixture.status.elapsed,
    live: ['1H', '2H', 'HT', 'ET', 'P', 'LIVE', 'BT'].includes(f.fixture.status.short),
    time: f.fixture.date,
  }));
}

async function theSportsDb() {
  const key = CONFIG.FOOTBALL.API_KEY || '3'; // "3" es la clave pública de pruebas
  const d = await fetchJSON(`https://www.thesportsdb.com/api/v1/json/${key}/eventsday.php?d=${today()}&s=Soccer`);
  return (d.events || []).map((e) => {
    const st = (e.strStatus || '').toUpperCase();
    return {
      league: e.strLeague,
      home: e.strHomeTeam,
      away: e.strAwayTeam,
      hs: e.intHomeScore,
      as: e.intAwayScore,
      status: st || 'NS',
      minute: e.strProgress || '',
      live: /1H|2H|HT|LIVE|ET|PEN/.test(st),
      time: e.strTimestamp ? e.strTimestamp + 'Z' : `${e.dateEvent}T${e.strTime || '00:00:00'}Z`,
    };
  });
}

export async function renderFootball() {
  const box = $('#scores');
  if (!box) return;
  try {
    const usingApiFootball = CONFIG.FOOTBALL.PROVIDER === 'api-football' && CONFIG.FOOTBALL.API_KEY;
    let matches = usingApiFootball ? await apiFootball() : await theSportsDb();
    // En directo primero, luego por hora.
    matches = matches
      .sort((a, b) => (b.live - a.live) || (new Date(a.time) - new Date(b.time)))
      .slice(0, 12);
    if (!matches.length) {
      box.innerHTML = '<p class="muted">Hoy no hay partidos en el calendario.</p>';
      return;
    }
    box.innerHTML = matches.map((m) => {
      const hasScore = m.hs !== null && m.hs !== undefined && m.hs !== '';
      const state = m.live
        ? `<span class="score-live">● ${m.status === 'HT' ? 'Descanso' : (m.minute ? m.minute + "'" : 'En juego')}</span>`
        : ['FT', 'AET', 'PEN', 'MATCH FINISHED'].includes(m.status)
          ? '<span class="score-ft">Final</span>'
          : `<span class="score-time">${new Date(m.time).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}</span>`;
      return `
        <div class="score-row ${m.live ? 'is-live' : ''}">
          <small class="score-league">${esc(m.league || '')}</small>
          <div class="score-teams">
            <span>${esc(m.home)}</span><b>${hasScore ? esc(m.hs) : '-'}</b>
            <span>${esc(m.away)}</span><b>${hasScore ? esc(m.as) : '-'}</b>
          </div>
          ${state}
        </div>`;
    }).join('') + (usingApiFootball ? '' : '<p class="tiny muted">Datos: TheSportsDB. Para marcadores al segundo, añade tu clave de API-Football en config.js.</p>');
  } catch {
    box.innerHTML = '<p class="muted">Los resultados no están disponibles ahora mismo. Lo volveremos a intentar en un momento.</p>';
  }
}

/* ------------------------------------------------------------------
 *  TENDENCIAS: las 5 más leídas
 *  Puntuación = clics guardados en este navegador (con más peso)
 *  + número de medios que cubren la noticia (dato del feed).
 * ------------------------------------------------------------------ */

export function trackRead(item) {
  const reads = store.get('reads', {});
  const r = reads[item.id] || { n: 0, item: { ...item, related: [] } };
  r.n++;
  r.t = Date.now();
  reads[item.id] = r;
  // Mantener solo lo de los últimos 3 días.
  for (const [id, v] of Object.entries(reads)) if (Date.now() - v.t > 3 * 864e5) delete reads[id];
  store.set('reads', reads);
}

export function trending(pool) {
  const reads = store.get('reads', {});
  const scored = new Map();
  for (const n of pool) scored.set(n.id, { item: n, score: (n.related?.length || 0) + (reads[n.id]?.n || 0) * 3 });
  for (const [id, r] of Object.entries(reads)) {
    if (!scored.has(id)) scored.set(id, { item: r.item, score: r.n * 3 });
  }
  return [...scored.values()].sort((a, b) => b.score - a.score).slice(0, 5).map((s) => s.item);
}

export function renderTrending(pool, onOpen) {
  const box = $('#trending');
  if (!box) return;
  const top = trending(pool);
  box.innerHTML = top.length
    ? top.map((n, i) => `
      <a class="trend" href="${esc(n.url)}" target="_blank" rel="noopener" data-id="${esc(n.id)}">
        <span class="trend-n">${i + 1}</span>
        <span><strong>${esc(n.title)}</strong><small>${esc(n.source)} · ${timeAgo(n.publishedAt)}</small></span>
      </a>`).join('')
    : '<p class="muted">Aún no hay tendencias.</p>';
  box.querySelectorAll('.trend').forEach((a) => {
    a.addEventListener('click', () => onOpen(top.find((n) => n.id === a.dataset.id)));
  });
}
