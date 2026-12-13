/**
 * Chatbot flotante "Pregúntale a ZASCA".
 * - Resume las noticias del día.
 * - Responde dudas sobre una noticia concreta (botón 💬 de cada tarjeta).
 * - Recomienda noticias parecidas.
 * Usa un endpoint de IA compatible con OpenAI (config.js). Si falla,
 * responde en "modo básico" con los titulares cargados, sin inventar nada.
 */
import { CONFIG } from './config.js';
import { $, esc, fetchTimeout, keywords, similarity, timeAgo } from './utils.js';

let getPool = () => [];
let focus = null;            // noticia sobre la que se pregunta
const history = [];          // conversación (para dar contexto a la IA)

export function initChat(poolFn) {
  getPool = poolFn;
  const panel = $('#chat');
  const form = $('#chat-form');
  const input = $('#chat-input');

  const toggle = (open) => {
    panel.classList.toggle('open', open ?? !panel.classList.contains('open'));
    const isOpen = panel.classList.contains('open');
    panel.setAttribute('aria-hidden', String(!isOpen));
    $('#chat-fab').setAttribute('aria-expanded', String(isOpen));
    if (isOpen) {
      if (!$('#chat-log').children.length) {
        say('bot', '¡Hola! Soy ZASCA ⚡ Te resumo el día, te explico una noticia o te recomiendo otras parecidas. ¿Qué quieres saber?');
      }
      setTimeout(() => input.focus(), 50);
    }
  };

  $('#chat-fab').addEventListener('click', () => toggle());
  $('#chat-close').addEventListener('click', () => toggle(false));
  document.querySelectorAll('[data-open-chat]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); toggle(true); }));
  $$chips().forEach((chip) => chip.addEventListener('click', () => ask(chip.dataset.q)));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    input.value = '';
    ask(q);
  });

  // API para el resto de la app: abrir el chat centrado en una noticia.
  return {
    askAbout(item) {
      focus = item;
      toggle(true);
      say('bot', `Vale, hablemos de: <b>${esc(item.title)}</b> (${esc(item.source)}). ¿Qué quieres saber?`, true);
      renderRecommendations(item);
    },
  };
}

const $$chips = () => [...document.querySelectorAll('.chat-chip')];

function say(who, text, html = false) {
  const log = $('#chat-log');
  const div = document.createElement('div');
  div.className = `msg msg-${who}`;
  if (html) div.innerHTML = text; else div.textContent = text;
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
  return div;
}

/** Noticias más parecidas a una dada (o a un texto). */
export function similarNews(itemOrText, n = 3) {
  const base = keywords(typeof itemOrText === 'string' ? itemOrText : `${itemOrText.title} ${itemOrText.summary}`);
  const id = typeof itemOrText === 'string' ? null : itemOrText.id;
  return getPool()
    .filter((x) => x.id !== id && !x.fallback)
    .map((x) => ({ x, s: similarity(base, keywords(`${x.title} ${x.summary}`)) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((r) => r.x);
}

function renderRecommendations(item, text) {
  const recs = similarNews(item || text);
  if (!recs.length) return;
  say('bot', '<small>📌 Te puede interesar:</small>' + recs.map((r) =>
    `<a class="chat-rec" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}<small>${esc(r.source)} · ${timeAgo(r.publishedAt)}</small></a>`).join(''), true);
}

/** Lista de titulares que se envía a la IA como contexto. */
function headlinesContext() {
  return getPool()
    .filter((n) => !n.fallback)
    .slice(0, 45)
    .map((n, i) => `${i + 1}. [${n.section}] ${n.title} — ${n.source} (${timeAgo(n.publishedAt)})${n.summary ? ': ' + n.summary : ''}`)
    .join('\n');
}

async function callAI(question) {
  const system = [
    'Eres ZASCA, el asistente de un diario digital en español. Responde en español, con tono cercano y directo, en 120 palabras como máximo.',
    'Básate SOLO en los titulares y resúmenes que te doy; si algo no está ahí, dilo y sugiere leer la fuente original. No inventes datos.',
    'Usa viñetas cortas cuando resumas. No reproduzcas artículos completos.',
    `Titulares disponibles ahora:\n${headlinesContext()}`,
    focus ? `El usuario pregunta sobre esta noticia: «${focus.title}» (${focus.source}). Resumen: ${focus.summary}. Otros titulares relacionados: ${(focus.related || []).map((r) => r.title).join(' | ')}` : '',
  ].filter(Boolean).join('\n\n');

  const headers = { 'Content-Type': 'application/json' };
  if (CONFIG.AI.API_KEY) headers.Authorization = `Bearer ${CONFIG.AI.API_KEY}`;
  const res = await fetchTimeout(CONFIG.AI.ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: CONFIG.AI.MODEL,
      messages: [{ role: 'system', content: system }, ...history.slice(-6), { role: 'user', content: question }],
    }),
  }, 30000);
  if (!res.ok) throw new Error(`IA HTTP ${res.status}`);
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || data.reply || data.text;
  if (!text) throw new Error('IA sin respuesta');
  return text;
}

/** Respuesta sin IA, construida con los titulares cargados. */
function basicAnswer(question) {
  const q = question.toLowerCase();
  const pool = getPool().filter((n) => !n.fallback);
  if (!pool.length) return 'Ahora mismo no tengo noticias cargadas. Prueba en unos segundos. 🙏';
  if (focus && !/resum|día|dia|hoy/.test(q)) {
    return `Sobre «${focus.title}»: ${focus.summary || 'no tengo más detalles'}. Para leerlo entero, pulsa «Leer en la fuente».`;
  }
  if (/resum|día|dia|hoy|pasa/.test(q)) {
    return 'Lo más destacado ahora mismo:\n' + pool.slice(0, 6).map((n) => `• ${n.title} (${n.source})`).join('\n');
  }
  const found = similarNews(question, 5);
  return found.length
    ? 'Esto es lo que he encontrado:\n' + found.map((n) => `• ${n.title} (${n.source})`).join('\n')
    : 'No encuentro nada sobre eso en las noticias de hoy. Prueba con el buscador 🔍.';
}

/** Markdown mínimo y seguro (negritas y saltos de línea). */
const md = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');

async function ask(question) {
  say('user', question);
  const typing = say('bot', '<span class="typing"><i></i><i></i><i></i></span>', true);
  let answer;
  try {
    answer = md(await callAI(question));
  } catch (e) {
    console.warn('[ZASCA] IA no disponible, modo básico:', e.message);
    answer = md(basicAnswer(question)) + '<br><small class="muted">(modo básico, sin IA)</small>';
  }
  typing.innerHTML = answer;
  history.push({ role: 'user', content: question }, { role: 'assistant', content: typing.textContent });
  if (/recomien|parecid|similar|más como|mas como/i.test(question)) renderRecommendations(focus, focus ? null : question);
  $('#chat-log').scrollTop = 1e9;
}
