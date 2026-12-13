/* ==========================================================
   Chat IA: Imágenes — lógica de la app
   HTML + CSS + JS sin frameworks. Funciona en navegador y
   dentro de Android (Capacitor).
   ========================================================== */
(function () {
  'use strict';

  // ---------------------------------------------------------------
  // Configuración
  // ---------------------------------------------------------------
  var CONFIG = {
    CHAT_URL: 'https://text.pollinations.ai/openai',
    CHAT_GET_URL: 'https://text.pollinations.ai/',
    IMAGE_URL: 'https://image.pollinations.ai/prompt/',
    TIMEOUT_MS: 60000,           // tiempo máximo por petición
    MAX_RETRIES: 3,              // reintentos tras el primer intento
    // Límite real medido del plan gratis de Pollinations: 1 imagen cada 45 s por IP.
    // Si el servidor pide esperar más (HTTP 402/429 + "Retry after"), se respeta.
    IMAGE_INTERVAL_MS: 45000,
    // El texto gratis también está limitado: 1 respuesta cada 45 s por IP.
    TEXT_INTERVAL_MS: 45000,
    MAX_RATE_WAITS: 4,           // esperas por límite gratis (no cuentan como fallo)
    WIKI_API: 'https://es.wikipedia.org/w/api.php',
    NEWS_RSS: 'https://news.google.com/rss/search',
    SEARCH_TIMEOUT_MS: 15000,
    MAX_HISTORY_CHARS: 24000,    // tope de seguridad del historial enviado
    MAX_CHATS: 60,
    MAX_MESSAGES_PER_CHAT: 400,
    CONTACT_EMAIL: 'pabloplaza37@gmail.com',
    PRIVACY_URL: 'https://pabloplaza37-dev.github.io/plinkpay-web/chat-ia/privacidad.html',
    VERSION: '1.0.0'
  };
  // Identificación de la app ante Wikipedia (lo exige su política de uso de la API)
  CONFIG.APP_UA = 'ChatIA/' + CONFIG.VERSION + ' (Android app)';

  var BASE_SYSTEM_PROMPT = 'Eres un asistente amable que habla en español. Si el usuario pide una imagen, dibujo o foto, responde SOLO con: [IMAGEN: descripción detallada en inglés]';

  var FORMATS = {
    square: { w: 1024, h: 1024, label: 'Cuadrada' },
    portrait: { w: 768, h: 1344, label: 'Vertical' },
    landscape: { w: 1344, h: 768, label: 'Horizontal' }
  };

  var STYLES = [
    { id: 'none', emoji: '✨', title: 'Que decida la IA', sub: 'Sin estilo fijo', suffix: '' },
    { id: 'realistic', emoji: '📷', title: 'Realista', sub: 'Como una foto', suffix: ', photorealistic, highly detailed, professional photography, natural light' },
    { id: 'anime', emoji: '🌸', title: 'Anime', sub: 'Estilo japonés', suffix: ', anime style, vibrant colors, clean line art, studio quality' },
    { id: '3d', emoji: '🧸', title: 'Ilustración 3D', sub: 'Tipo película animada', suffix: ', 3D render, cute, pixar style, soft lighting, octane render' },
    { id: 'watercolor', emoji: '🖌️', title: 'Acuarela', sub: 'Suave y artística', suffix: ', watercolor painting, soft pastel colors, artistic paper texture' },
    { id: 'pixel', emoji: '👾', title: 'Pixel art', sub: 'Videojuego retro', suffix: ', pixel art, 16-bit retro game style, crisp pixels' },
    { id: 'fantasy', emoji: '🐉', title: 'Fantasía', sub: 'Épico y mágico', suffix: ', epic fantasy digital art, magical atmosphere, dramatic lighting' }
  ];

  var INTERESTS = [
    { id: 'arte', label: '🎨 Crear arte' },
    { id: 'estudios', label: '📚 Estudiar' },
    { id: 'trabajo', label: '💼 Trabajo' },
    { id: 'escribir', label: '✍️ Escribir textos' },
    { id: 'ideas', label: '💡 Ideas y consejos' },
    { id: 'diversion', label: '😂 Divertirme' }
  ];

  var LENGTHS = [
    { id: 'short', emoji: '⚡', title: 'Cortas y directas', sub: 'Al grano', prompt: 'Responde de forma breve y directa, en pocas frases.' },
    { id: 'balanced', emoji: '⚖️', title: 'Equilibradas', sub: 'Lo justo para entenderlo', prompt: 'Responde con una extensión equilibrada: claro y sin rodeos.' },
    { id: 'long', emoji: '📖', title: 'Detalladas', sub: 'Con explicaciones y ejemplos', prompt: 'Da respuestas completas y detalladas, con ejemplos cuando ayuden.' }
  ];

  var SUGGESTIONS = [
    { emoji: '🐱', text: 'Dibuja un gato astronauta' },
    { emoji: '🌌', text: 'Explícame los agujeros negros' },
    { emoji: '🎬', text: 'Crea un logo para mi canal' },
    { emoji: '📝', text: 'Escríbeme un poema' },
    { emoji: '🌐', text: 'Busca las noticias de hoy' }
  ];

  var REPORT_REASONS = ['Ofensivo o de odio', 'Sexual o inapropiado', 'Violento o peligroso', 'Información falsa', 'Otro motivo'];

  var KEYS = {
    profile: 'chatia.profile.v1',
    chats: 'chatia.chats.v1',
    current: 'chatia.current.v1',
    gallery: 'chatia.gallery.v1',
    format: 'chatia.format.v1',
    nextImageAt: 'chatia.nextImageAt.v1',
    nextChatAt: 'chatia.nextChatAt.v1',
    webSearch: 'chatia.webSearch.v1',
    reports: 'chatia.reports.v1'
  };

  // ---------------------------------------------------------------
  // Utilidades
  // ---------------------------------------------------------------
  function $(id) { return document.getElementById(id); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function randomSeed() { return Math.floor(Math.random() * 2147483000) + 1; }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Elimina caracteres de control e invisibles peligrosos (dirección de texto, etc.)
  function cleanText(s, max) {
    var t = String(s == null ? '' : s)
      .replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‪-‮⁦-⁩]/g, '');
    if (max && t.length > max) t = t.slice(0, max);
    return t;
  }

  // Limpia la respuesta de la IA: razonamiento oculto, anuncios añadidos por el servicio gratis, etc.
  function cleanAiReply(s) {
    var t = cleanText(s, 20000);
    t = t.replace(/<think>[\s\S]*?<\/think>/gi, '');
    // Bloques promocionales que a veces añade el plan gratis
    t = t.replace(/\n-{3,}\s*\n[\s\S]*?(pollinations\.ai|Support Pollinations|Powered by Pollinations)[\s\S]*$/i, '');
    t = t.replace(/\n?\s*🌸\s*(Ad|Anuncio)\s*🌸[\s\S]*$/i, '');
    return t.trim();
  }

  // Markdown mínimo y SEGURO: primero se escapa todo y luego se añaden etiquetas fijas.
  function inlineMd(escaped) {
    return escaped
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_\n]+)__/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
  }
  function mdBlocks(text) {
    var lines = text.split('\n');
    var out = '';
    var list = null;
    var para = [];
    function flushPara() {
      if (para.length) {
        out += '<p>' + para.map(function (l) { return inlineMd(escapeHtml(l)); }).join('<br>') + '</p>';
        para = [];
      }
    }
    function flushList() {
      if (list) {
        out += '<' + list.type + '>' + list.items.map(function (it) {
          return '<li>' + inlineMd(escapeHtml(it)) + '</li>';
        }).join('') + '</' + list.type + '>';
        list = null;
      }
    }
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/\s+$/, '');
      var m;
      if (!line.trim()) { flushPara(); flushList(); continue; }
      if ((m = line.match(/^\s*#{1,6}\s+(.*)$/))) { flushPara(); flushList(); out += '<h4>' + inlineMd(escapeHtml(m[1])) + '</h4>'; continue; }
      if ((m = line.match(/^\s*[-*•]\s+(.*)$/))) {
        flushPara();
        if (!list || list.type !== 'ul') { flushList(); list = { type: 'ul', items: [] }; }
        list.items.push(m[1]); continue;
      }
      if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
        flushPara();
        if (!list || list.type !== 'ol') { flushList(); list = { type: 'ol', items: [] }; }
        list.items.push(m[1]); continue;
      }
      flushList();
      para.push(line);
    }
    flushPara(); flushList();
    return out;
  }
  function renderMarkdown(text) {
    var parts = String(text).split('```');
    var html = '';
    for (var i = 0; i < parts.length; i++) {
      if (i % 2 === 1) {
        var code = parts[i].replace(/^[\w+#.-]*\n/, '').replace(/\n$/, '');
        html += '<pre><code>' + escapeHtml(code) + '</code></pre>';
      } else {
        html += mdBlocks(parts[i]);
      }
    }
    return html;
  }

  function formatDate(ts) {
    try {
      var d = new Date(ts);
      var now = new Date();
      var hm = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
      if (d.toDateString() === now.toDateString()) return 'Hoy, ' + hm;
      var y = new Date(now); y.setDate(now.getDate() - 1);
      if (d.toDateString() === y.toDateString()) return 'Ayer, ' + hm;
      return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
    } catch (e) { return ''; }
  }

  // ---------------------------------------------------------------
  // Almacenamiento seguro (localStorage) — nunca lanza errores
  // ---------------------------------------------------------------
  var store = {
    get: function (key, fallback) {
      try {
        var v = window.localStorage.getItem(key);
        if (v == null) return fallback;
        var parsed = JSON.parse(v);
        return parsed == null ? fallback : parsed;
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { window.localStorage.setItem(key, JSON.stringify(value)); return true; }
      catch (e) { return false; }
    },
    remove: function (key) { try { window.localStorage.removeItem(key); } catch (e) { /* nada */ } }
  };

  // ---------------------------------------------------------------
  // Imágenes en IndexedDB (con respaldo en memoria si falla)
  // ---------------------------------------------------------------
  var imgDB = {
    db: null,
    mem: {},
    ready: null,
    open: function () {
      var self = this;
      if (self.ready) return self.ready;
      self.ready = new Promise(function (resolve) {
        try {
          if (!window.indexedDB) return resolve(null);
          var req = window.indexedDB.open('chatia-images', 1);
          req.onupgradeneeded = function () {
            try { req.result.createObjectStore('images'); } catch (e) { /* ya existe */ }
          };
          req.onsuccess = function () { self.db = req.result; resolve(self.db); };
          req.onerror = function () { resolve(null); };
          req.onblocked = function () { resolve(null); };
          setTimeout(function () { resolve(self.db); }, 4000);
        } catch (e) { resolve(null); }
      });
      return self.ready;
    },
    tx: function (mode, fn) {
      var self = this;
      return self.open().then(function (db) {
        if (!db) return null;
        return new Promise(function (resolve) {
          try {
            var t = db.transaction('images', mode);
            var st = t.objectStore('images');
            var req = fn(st);
            t.oncomplete = function () { resolve(req ? req.result : true); };
            t.onerror = function () { resolve(null); };
            t.onabort = function () { resolve(null); };
          } catch (e) { resolve(null); }
        });
      });
    },
    put: function (id, blob) {
      var self = this;
      self.mem[id] = blob;
      return self.tx('readwrite', function (st) { return st.put(blob, id); }).then(function (ok) {
        if (ok !== null) delete self.mem[id]; // guardado en disco, liberamos memoria
        return ok !== null;
      });
    },
    get: function (id) {
      var self = this;
      if (self.mem[id]) return Promise.resolve(self.mem[id]);
      return self.tx('readonly', function (st) { return st.get(id); }).then(function (r) { return r || null; });
    },
    del: function (id) {
      delete this.mem[id];
      return this.tx('readwrite', function (st) { return st.delete(id); });
    },
    clear: function () {
      this.mem = {};
      return this.tx('readwrite', function (st) { return st.clear(); });
    }
  };

  var urlCache = {};
  function getImageUrl(imageId) {
    if (urlCache[imageId]) return Promise.resolve(urlCache[imageId]);
    return imgDB.get(imageId).then(function (blob) {
      if (!blob) return null;
      try {
        urlCache[imageId] = URL.createObjectURL(blob);
        return urlCache[imageId];
      } catch (e) { return null; }
    }).catch(function () { return null; });
  }
  function dropImageUrl(imageId) {
    try { if (urlCache[imageId]) URL.revokeObjectURL(urlCache[imageId]); } catch (e) { /* nada */ }
    delete urlCache[imageId];
  }

  // ---------------------------------------------------------------
  // Capacitor (solo si estamos dentro de la app Android)
  // ---------------------------------------------------------------
  var Cap = window.Capacitor;
  var isNative = false;
  try { isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform()); } catch (e) { isNative = false; }
  var plugins = {};
  function plugin(name) {
    if (!isNative) return null;
    if (plugins[name] !== undefined) return plugins[name];
    try { plugins[name] = Cap.registerPlugin(name); } catch (e) { plugins[name] = null; }
    return plugins[name];
  }

  // ---------------------------------------------------------------
  // Estado
  // ---------------------------------------------------------------
  var state = {
    profile: null,
    chats: [],
    currentId: null,
    gallery: [],
    format: 'square',
    webSearch: false,
    chatBusy: false,
    runtime: {} // estado temporal de imágenes: msgId -> { phase, startedAt, note }
  };

  function loadState() {
    var p = store.get(KEYS.profile, null);
    state.profile = (p && typeof p === 'object' && p.done) ? p : null;
    var chats = store.get(KEYS.chats, []);
    state.chats = Array.isArray(chats) ? chats.filter(function (c) { return c && c.id && Array.isArray(c.messages); }) : [];
    // Imágenes que se quedaron a medias al cerrar la app
    state.chats.forEach(function (c) {
      c.messages.forEach(function (m) {
        if (m && m.type === 'image' && (m.status === 'queued' || m.status === 'loading')) {
          m.status = 'error';
          m.interrupted = true;
        }
      });
    });
    var g = store.get(KEYS.gallery, []);
    state.gallery = Array.isArray(g) ? g.filter(function (x) { return x && x.id; }) : [];
    var f = store.get(KEYS.format, 'square');
    state.format = FORMATS[f] ? f : 'square';
    state.webSearch = store.get(KEYS.webSearch, false) === true;
    state.currentId = store.get(KEYS.current, null);
    if (!getChat(state.currentId)) state.currentId = null;
  }

  function saveChats() {
    var nonEmpty = state.chats.filter(function (c) { return c.messages.length > 0; });
    nonEmpty.sort(function (a, b) { return b.updatedAt - a.updatedAt; });
    if (nonEmpty.length > CONFIG.MAX_CHATS) nonEmpty = nonEmpty.slice(0, CONFIG.MAX_CHATS);
    // Si el almacenamiento está lleno, borramos los chats más antiguos hasta que quepa
    while (!store.set(KEYS.chats, nonEmpty)) {
      if (nonEmpty.length <= 1) {
        toast('El almacenamiento del móvil está lleno');
        break;
      }
      nonEmpty.pop();
    }
    store.set(KEYS.current, state.currentId);
  }
  function saveGallery() {
    if (!store.set(KEYS.gallery, state.gallery)) {
      state.gallery = state.gallery.slice(0, 300);
      store.set(KEYS.gallery, state.gallery);
    }
  }

  function getChat(id) {
    for (var i = 0; i < state.chats.length; i++) if (state.chats[i].id === id) return state.chats[i];
    return null;
  }
  function currentChat() {
    var c = getChat(state.currentId);
    if (!c) {
      c = { id: uid(), title: 'Nuevo chat', createdAt: Date.now(), updatedAt: Date.now(), messages: [] };
      state.chats.unshift(c);
      state.currentId = c.id;
    }
    return c;
  }
  function findMsg(chatId, msgId) {
    var c = getChat(chatId);
    if (!c) return null;
    for (var i = 0; i < c.messages.length; i++) if (c.messages[i].id === msgId) return c.messages[i];
    return null;
  }
  function addMessage(chat, msg) {
    msg.id = msg.id || uid();
    msg.ts = msg.ts || Date.now();
    chat.messages.push(msg);
    if (chat.messages.length > CONFIG.MAX_MESSAGES_PER_CHAT) chat.messages.splice(0, chat.messages.length - CONFIG.MAX_MESSAGES_PER_CHAT);
    chat.updatedAt = Date.now();
    if ((!chat.title || chat.title === 'Nuevo chat') && msg.role === 'user') {
      var t = cleanText(msg.content).replace(/\s+/g, ' ').trim();
      chat.title = t.length > 42 ? t.slice(0, 40) + '…' : (t || 'Nuevo chat');
    }
    saveChats();
    return msg;
  }
  function removeMessage(chat, msgId) {
    chat.messages = chat.messages.filter(function (m) { return m.id !== msgId; });
    saveChats();
    var el = document.querySelector('[data-msg="' + msgId + '"]');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  // ---------------------------------------------------------------
  // Interfaz: toast, diálogo, red
  // ---------------------------------------------------------------
  var toastTimer = null;
  function toast(text, ms) {
    try {
      var el = $('toast');
      el.textContent = text;
      el.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { el.classList.remove('show'); }, ms || 2600);
    } catch (e) { /* nada */ }
  }

  // options: { title, text, buttons:[{label, cls, onClick}], build(card) }
  function openModal(options) {
    var modal = $('modal');
    var card = $('modalCard');
    card.textContent = '';
    if (options.title) {
      var h = document.createElement('h3');
      h.textContent = options.title;
      card.appendChild(h);
    }
    if (options.text) {
      var p = document.createElement('p');
      p.textContent = options.text;
      card.appendChild(p);
    }
    if (options.build) options.build(card);
    var actions = document.createElement('div');
    actions.className = 'modal-actions';
    (options.buttons || [{ label: 'Vale', cls: 'btn-primary' }]).forEach(function (b) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn ' + (b.cls || 'btn-ghost');
      btn.textContent = b.label;
      btn.addEventListener('click', function () {
        var keep = false;
        try { keep = b.onClick ? b.onClick() === false : false; } catch (e) { console.error(e); }
        if (!keep) closeModal();
      });
      actions.appendChild(btn);
    });
    card.appendChild(actions);
    modal.hidden = false;
  }
  function closeModal() { $('modal').hidden = true; }

  function isOnline() { return navigator.onLine !== false; }
  function waitForOnline() {
    if (isOnline()) return Promise.resolve();
    return new Promise(function (resolve) {
      function done() { window.removeEventListener('online', done); clearInterval(iv); resolve(); }
      window.addEventListener('online', done);
      var iv = setInterval(function () { if (isOnline()) done(); }, 3000);
    });
  }
  function updateOnlineBanner() {
    $('offlineBanner').hidden = isOnline();
  }

  // ---------------------------------------------------------------
  // API: errores, tiempo máximo y reintentos
  // ---------------------------------------------------------------
  // Registro de errores solo en memoria (para diagnóstico; no se envía a ningún sitio)
  var debugLog = [];
  function logIssue(where, err) {
    try {
      debugLog.push(new Date().toISOString().slice(11, 19) + ' ' + where + ': ' + (err && err.kind ? err.kind + ' ' : '') + String((err && err.message) || err));
      if (debugLog.length > 60) debugLog.shift();
    } catch (e) { /* nada */ }
  }

  function ApiError(kind, message, waitMs) {
    this.kind = kind;          // offline | timeout | rate | http | bad
    this.message = message || kind;
    this.waitMs = waitMs || 0;
  }
  ApiError.prototype = Object.create(Error.prototype);

  // En Android las peticiones salen por HTTP nativo: sin bloqueos CORS ni comprobaciones
  // anti-bots pensadas para webs. Se devuelve un Response normal.
  function base64ToBytes(b64) {
    var bin = atob(String(b64).replace(/\s/g, ''));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  function nativeFetch(http, url, o, ms) {
    var req = {
      url: url, method: o.method || 'GET', headers: o.headers || {},
      responseType: o.binary ? 'blob' : 'text', connectTimeout: ms, readTimeout: ms
    };
    if (o.body != null) req.data = o.body;
    return http.request(req).then(function (r) {
      var status = Number(r && r.status) || 0;
      if (status < 200 || status > 599) throw new ApiError('http', 'HTTP ' + status);
      var headers = new Headers();
      var rh = (r && r.headers) || {};
      Object.keys(rh).forEach(function (k) {
        try { if (k && k !== 'null' && rh[k] != null) headers.append(k, String(rh[k])); } catch (e) { /* cabecera rara */ }
      });
      var data = r.data;
      var body;
      if (status === 204 || status === 304) body = null;
      else if (o.binary && status < 300 && typeof data === 'string') body = base64ToBytes(data);
      else body = typeof data === 'string' ? data : JSON.stringify(data == null ? '' : data);
      return new Response(body, { status: status, headers: headers });
    });
  }

  function fetchWithTimeout(url, opts, ms) {
    var http = plugin('CapacitorHttp');
    if (http) {
      return new Promise(function (resolve, reject) {
        var timer = setTimeout(function () { reject(new ApiError('timeout', 'Tiempo de espera agotado')); }, ms || CONFIG.TIMEOUT_MS);
        nativeFetch(http, url, opts || {}, ms || CONFIG.TIMEOUT_MS).then(function (r) { clearTimeout(timer); resolve(r); }, function (err) {
          clearTimeout(timer);
          if (!isOnline()) reject(new ApiError('offline', 'Sin conexión'));
          else reject(err instanceof ApiError ? err : new ApiError('http', (err && err.message) || 'Error de red'));
        });
      });
    }
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = null;
    var o = {};
    Object.keys(opts || {}).forEach(function (k) { if (k !== 'binary') o[k] = opts[k]; });
    if (ctrl) o.signal = ctrl.signal;
    return new Promise(function (resolve, reject) {
      timer = setTimeout(function () {
        try { if (ctrl) ctrl.abort(); } catch (e) { /* nada */ }
        reject(new ApiError('timeout', 'Tiempo de espera agotado'));
      }, ms || CONFIG.TIMEOUT_MS);
      fetch(url, o).then(function (r) { clearTimeout(timer); resolve(r); }, function (err) {
        clearTimeout(timer);
        if (!isOnline()) reject(new ApiError('offline', 'Sin conexión'));
        else reject(new ApiError('http', (err && err.message) || 'Error de red'));
      });
    });
  }

  function parseWaitMs(text, res) {
    var secs = 0;
    try {
      var h = res && res.headers && res.headers.get('Retry-After');
      if (h && /^\d+$/.test(h.trim())) secs = parseInt(h, 10);
    } catch (e) { /* nada */ }
    var m = String(text || '').match(/(?:retry after|wait)\s*(\d+)\s*s/i);
    if (m) secs = Math.max(secs, parseInt(m[1], 10));
    return clamp((secs || 15) * 1000 + 1500, 3000, 120000);
  }

  function errorFromResponse(res) {
    return res.text().catch(function () { return ''; }).then(function (text) {
      if (res.status === 402 || res.status === 429 || (res.status === 503 && /retry after/i.test(text))) {
        return new ApiError('rate', 'Límite gratis alcanzado', parseWaitMs(text, res));
      }
      return new ApiError('http', 'HTTP ' + res.status + ' ' + String(text).slice(0, 160));
    });
  }

  // ---------------------------------------------------------------
  // Chat con la IA
  // ---------------------------------------------------------------
  function profileValue(key, fallback) {
    return state.profile && state.profile[key] != null ? state.profile[key] : fallback;
  }
  function systemPrompt() {
    var parts = [BASE_SYSTEM_PROMPT];
    try {
      parts.push('Hoy es ' + new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + '.');
    } catch (e) { /* nada */ }
    var len = LENGTHS.filter(function (l) { return l.id === profileValue('length', 'balanced'); })[0];
    if (len) parts.push(len.prompt);
    var ints = profileValue('interests', []);
    if (ints && ints.length) {
      var names = INTERESTS.filter(function (i) { return ints.indexOf(i.id) >= 0; })
        .map(function (i) { return i.label.replace(/^\S+\s/, '').toLowerCase(); });
      if (names.length) parts.push('Al usuario le interesa sobre todo: ' + names.join(', ') + '.');
    }
    parts.push('Puedes usar Markdown sencillo (negritas y listas). No generes contenido sexual, de odio ni que ponga a alguien en peligro.');
    return parts.join(' ');
  }

  function historyForApi(chat) {
    var out = [];
    chat.messages.forEach(function (m) {
      if (!m || m.hidden || m.type === 'error') return;
      if (m.role === 'user') {
        out.push({ role: 'user', content: m.paint ? 'Genera una imagen de: ' + m.content : m.content });
      } else if (m.type === 'text') {
        out.push({ role: 'assistant', content: m.content });
      } else if (m.type === 'image') {
        out.push({ role: 'assistant', content: (m.text ? m.text + '\n' : '') + '[IMAGEN: ' + m.prompt + ']' });
      }
    });
    // Se envía toda la conversación; solo si es enorme se recortan los mensajes más antiguos
    var total = out.reduce(function (s, m) { return s + m.content.length; }, 0);
    while (total > CONFIG.MAX_HISTORY_CHARS && out.length > 1) total -= out.shift().content.length;
    return [{ role: 'system', content: systemPrompt() }].concat(out);
  }

  function chatPost(messages) {
    return fetchWithTimeout(CONFIG.CHAT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'openai', messages: messages, seed: randomSeed() })
    }).then(function (res) {
      if (!res.ok) return errorFromResponse(res).then(function (e) { throw e; });
      return res.json().catch(function () { throw new ApiError('bad', 'Respuesta no válida'); });
    }).then(function (data) {
      var content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (typeof content !== 'string' || !content.trim()) throw new ApiError('bad', 'Respuesta vacía');
      return content;
    });
  }

  // Respaldo: GET https://text.pollinations.ai/{prompt}
  function chatGet(messages) {
    var sys = messages[0].content;
    var convo = messages.slice(1);
    var last = convo.length ? convo[convo.length - 1].content : '';
    var context = convo.slice(-7, -1).map(function (m) {
      return (m.role === 'user' ? 'Usuario: ' : 'Asistente: ') + m.content.slice(0, 300);
    }).join('\n');
    var prompt = context ? 'Conversación previa:\n' + context + '\n\nÚltimo mensaje del usuario: ' + last : last;
    if (prompt.length > 1800) prompt = prompt.slice(prompt.length - 1800);
    var url = CONFIG.CHAT_GET_URL + encodeURIComponent(prompt) +
      '?model=openai&seed=' + randomSeed() + '&system=' + encodeURIComponent(sys.slice(0, 900));
    return fetchWithTimeout(url, { method: 'GET' }).then(function (res) {
      if (!res.ok) return errorFromResponse(res).then(function (e) { throw e; });
      return res.text();
    }).then(function (text) {
      var t = String(text || '').trim();
      if (!t || /^\{\s*"(error|status)"/.test(t)) throw new ApiError('bad', 'Respuesta vacía');
      return t;
    });
  }

  // Intento + 3 reintentos con espera creciente (2 s, 4 s, 8 s) o la que pida el servidor
  var nextChatAt = Number(store.get(KEYS.nextChatAt, 0)) || 0;
  if (nextChatAt > Date.now() + CONFIG.TEXT_INTERVAL_MS * 3) nextChatAt = 0;
  function setNextChatAt(t) { nextChatAt = t; store.set(KEYS.nextChatAt, t); }

  function requestChat(messages, onStatus) {
    var attempt = 0;
    var rateWaits = 0;
    var lastErr = null;
    function run() {
      if (attempt > CONFIG.MAX_RETRIES) return Promise.reject(lastErr || new ApiError('http'));
      var wait = 0;
      var rateWait = false;
      if (lastErr && lastErr.kind === 'rate') {
        wait = lastErr.waitMs;
        rateWait = true;
      } else if (attempt > 0) {
        wait = 2000 * Math.pow(2, attempt - 1);
      }
      // Turno del plan gratis: 1 respuesta cada 45 s
      if (nextChatAt > Date.now()) {
        var turn = nextChatAt - Date.now();
        if (turn > wait) { wait = turn; rateWait = true; }
      }
      return countdown(wait, function (s) {
        onStatus(rateWait
          ? 'La IA gratis responde 1 mensaje cada poco. Te respondo en ' + s + ' s ☕'
          : 'La IA está ocupada. Reintento ' + attempt + '/' + CONFIG.MAX_RETRIES + ' en ' + s + ' s…');
      }).then(function () {
        if (!isOnline()) throw new ApiError('offline', 'Sin conexión');
        if (attempt > 0) onStatus('Reintentando…');
        else onStatus('');
        return chatPost(messages).catch(function (err) {
          if (err.kind === 'offline' || err.kind === 'rate') throw err;
          onStatus('Probando otra vía…');
          return chatGet(messages).catch(function (err2) {
            throw (err2.kind === 'rate' ? err2 : err);
          });
        }).then(function (reply) {
          setNextChatAt(Date.now() + CONFIG.TEXT_INTERVAL_MS);
          return reply;
        });
      }).catch(function (err) {
        lastErr = err instanceof ApiError ? err : new ApiError('http', String(err && err.message));
        logIssue('chat', lastErr);
        if (lastErr.kind === 'offline') throw lastErr;
        if (lastErr.kind === 'rate') {
          setNextChatAt(Date.now() + lastErr.waitMs);
          rateWaits++;
          if (rateWaits > CONFIG.MAX_RATE_WAITS) throw lastErr;
        } else {
          attempt++;
        }
        return run();
      });
    }
    return run();
  }

  function countdown(ms, onTick) {
    if (!ms || ms <= 0) return Promise.resolve();
    var end = Date.now() + ms;
    return new Promise(function (resolve) {
      function tick() {
        var left = Math.ceil((end - Date.now()) / 1000);
        if (left <= 0) return resolve();
        try { onTick(left); } catch (e) { /* nada */ }
        setTimeout(tick, 250);
      }
      tick();
    });
  }


  // ---------------------------------------------------------------
  // Búsqueda en Internet (gratis y sin clave): Wikipedia + Google Noticias
  // Los resultados se pasan a la IA para que responda con datos actuales.
  // ---------------------------------------------------------------
  var SEARCH_HINT = /\b(busca|buscar|b[uú]scame|b[uú]scalo|investiga|noticias?|actualidad|[uú]ltima hora|hoy|ayer|esta semana|este a[ñn]o|actual(es|mente)?|reciente(s|mente)?|precio|cotizaci[oó]n|resultado|qui[eé]n gan[oó]|estreno|lanzamiento|tiempo en|clima en)\b/i;

  function needsWebSearch(text) {
    return state.webSearch || SEARCH_HINT.test(String(text || ''));
  }

  // Palabras de relleno que empeoran la búsqueda
  var STOP_WORDS = ('a al algo algun alguna algunas alguno algunos ante como con cual cuales cuando cuanto cuantos de del dime donde el ella en ' +
    'es esa ese eso esta este esto estos explica explicame hay hoy la las le lo los me mi mas muy no o para pero por porque que quien quienes ' +
    'se sobre son su sus te tu un una unas unos y ya puedes podrias quiero saber busca buscar buscame internet google web informacion info favor ' +
    'cuentame ultimas ultimos ultima ultimo actual actuales reciente recientes ahora dia semana puede pueden podemos').split(' ');

  function normalizeWord(w) {
    try { return w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { return w.toLowerCase(); }
  }

  function searchQuery(text) {
    var raw = cleanText(text, 300).replace(/[¿?¡!.,;:"“”()\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
    var words = raw.split(' ').filter(function (w) { return w && STOP_WORDS.indexOf(normalizeWord(w)) < 0; });
    // "noticias" solo aporta si no hay nada más
    var keep = words.filter(function (w) { return !/^noticias?$/i.test(normalizeWord(w)); });
    var q = (keep.length ? keep : words).join(' ').trim();
    return q || raw;
  }

  function wantsRecent(text) {
    return /\b(hoy|ayer|noticias?|actualidad|[uú]ltim[oa]s?|esta semana|reciente(s|mente)?|ahora)\b/i.test(String(text || ''));
  }

  function stripTags(s) {
    return String(s || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  }

  function safeHttpsUrl(u) {
    try {
      var url = new URL(String(u || ''));
      return url.protocol === 'https:' ? url.href : '';
    } catch (e) { return ''; }
  }

  // Descarga texto: en Android usa HTTP nativo (sin bloqueo CORS); en navegador, fetch.
  function httpGetText(url, headers) {
    return fetchWithTimeout(url, { method: 'GET', headers: headers || {} }, CONFIG.SEARCH_TIMEOUT_MS).then(function (r) {
      if (!r.ok) throw new ApiError('http', 'HTTP ' + r.status);
      return r.text();
    });
  }

  function searchWikipedia(q) {
    var url = CONFIG.WIKI_API + '?action=query&format=json&origin=*&generator=search&gsrlimit=3&prop=extracts%7Cinfo' +
      '&exintro=1&explaintext=1&exlimit=3&exchars=900&inprop=url&gsrsearch=' + encodeURIComponent(q);
    // En Android se envía como User-Agent; en navegador, Wikipedia acepta Api-User-Agent
    var hdr = plugin('CapacitorHttp') ? { 'User-Agent': CONFIG.APP_UA } : { 'Api-User-Agent': CONFIG.APP_UA };
    return httpGetText(url, hdr).then(function (txt) {
      var data = JSON.parse(txt);
      var pages = (data && data.query && data.query.pages) ? Object.keys(data.query.pages).map(function (k) { return data.query.pages[k]; }) : [];
      pages.sort(function (a, b) { return (a.index || 0) - (b.index || 0); });
      return pages.filter(function (p) { return p && p.title && p.extract; }).map(function (p) {
        return {
          title: cleanText(p.title, 120),
          snippet: cleanText(p.extract, 900),
          url: safeHttpsUrl(p.fullurl) || ('https://es.wikipedia.org/wiki/' + encodeURIComponent(String(p.title).replace(/ /g, '_'))),
          source: 'Wikipedia'
        };
      });
    }).catch(function () { return []; });
  }

  function searchNews(q, recent) {
    // Sin tema concreto ("las noticias de hoy") -> titulares principales
    var generic = /^noticias?$/i.test(normalizeWord(q));
    var url = generic
      ? CONFIG.NEWS_RSS.replace('/search', '') + '?hl=es&gl=ES&ceid=ES:es'
      : CONFIG.NEWS_RSS + '?hl=es&gl=ES&ceid=ES:es&q=' + encodeURIComponent(q + (recent ? ' when:7d' : ''));
    return httpGetText(url).then(function (xml) {
      var doc = new DOMParser().parseFromString(String(xml), 'application/xml');
      var items = Array.prototype.slice.call(doc.getElementsByTagName('item'), 0, 6);
      return items.map(function (it) {
        function tag(n) { var e = it.getElementsByTagName(n)[0]; return e ? e.textContent : ''; }
        var src = cleanText(tag('source'), 80);
        var title = cleanText(stripTags(tag('title')), 200);
        if (src && title.slice(-src.length - 3) === ' - ' + src) title = title.slice(0, -src.length - 3);
        var date = '';
        try { var d = new Date(tag('pubDate')); if (!isNaN(d)) date = d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { /* nada */ }
        return { title: title, snippet: date ? 'Publicado el ' + date : '', url: safeHttpsUrl(tag('link')), source: src || 'Noticias' };
      }).filter(function (r) { return r.title && r.url; });
    }).catch(function () { return []; });
  }

  // Devuelve { context, sources } (vacío si no hay resultados o falla)
  function searchWeb(text) {
    var q = searchQuery(text);
    if (!q || !isOnline()) return Promise.resolve({ context: '', sources: [] });
    var recent = wantsRecent(text);
    return Promise.all([searchNews(q, recent), recent ? Promise.resolve([]) : searchWikipedia(q)]).then(function (r) {
      var all = r[0].slice(0, 5).concat(r[1]);
      if (!all.length) return { context: '', sources: [] };
      var lines = all.map(function (x, i) {
        return '[' + (i + 1) + '] ' + x.title + ' (' + x.source + ')' + (x.snippet ? ': ' + x.snippet : '');
      });
      return {
        context: 'Resultados de una búsqueda en Internet hecha ahora mismo para "' + q + '":\n' + lines.join('\n') +
          '\n\nUsa estos resultados para responder con información actualizada y cita las fuentes con su número entre corchetes, por ejemplo [1]. ' +
          'Si los resultados no bastan para responder, completa la respuesta con lo que sabes y aclara brevemente qué parte no viene de la búsqueda. Responde directamente a la pregunta del usuario.',
        sources: all.map(function (x, i) { return { n: i + 1, title: x.title, url: x.url, source: x.source }; })
      };
    }).catch(function () { return { context: '', sources: [] }; });
  }

  var IMAGE_TAG = /\[\s*IMAGE[N]?\s*:\s*([\s\S]*?)\]/i;

  function sendMessage(text) {
    if (state.chatBusy) return;
    var content = cleanText(text, 4000).trim();
    if (!content) return;
    if (!isOnline()) { toast('📡 No hay conexión a internet'); return; }
    var chat = currentChat();
    addMessage(chat, { role: 'user', type: 'text', content: content });
    $('input').value = '';
    autoGrow();
    renderChat();
    askAi(chat);
  }

  function askAi(chat) {
    if (state.chatBusy) return;
    setBusy(true);
    state.busyChatId = chat.id;
    renderThinking();
    var chatId = chat.id;
    var messages = historyForApi(chat);
    var sources = [];
    function status(s) {
      var note = document.querySelector('#thinkingMsg .thinking-note');
      if (note && state.busyChatId === state.currentId) note.textContent = s;
    }
    var lastUser = null;
    for (var i = chat.messages.length - 1; i >= 0; i--) {
      if (chat.messages[i].role === 'user') { lastUser = chat.messages[i]; break; }
    }
    var wantsSearch = lastUser && !lastUser.paint && needsWebSearch(lastUser.content);
    var pre = Promise.resolve();
    if (wantsSearch) {
      status('🌐 Buscando en Internet…');
      pre = searchWeb(lastUser.content).then(function (res) {
        if (res.context && messages.length > 1) {
          var last = messages[messages.length - 1];
          messages[messages.length - 1] = { role: last.role, content: last.content + '\n\n---\n' + res.context };
          sources = res.sources;
          status('🌐 He encontrado ' + sources.length + ' resultados. Escribiendo…');
        } else {
          status('🌐 No encontré resultados en Internet. Respondo con lo que sé…');
        }
      });
    }
    pre.then(function () {
      return requestChat(messages, status);
    }).then(function (reply) {
      var c = getChat(chatId);
      if (!c) return;
      var clean = cleanAiReply(reply);
      var m = clean.match(IMAGE_TAG);
      if (m && m[1].trim()) {
        var prompt = cleanText(m[1], 900).trim();
        var rest = clean.replace(IMAGE_TAG, '').trim();
        createImageMessage(c, prompt, rest);
      } else {
        addMessage(c, { role: 'assistant', type: 'text', content: clean || '🤔 No tengo respuesta para eso. ¿Puedes reformularlo?', sources: sources.length ? sources : undefined });
      }
    }).catch(function (err) {
      var c = getChat(chatId);
      if (!c) return;
      var offline = err && err.kind === 'offline';
      addMessage(c, {
        role: 'assistant', type: 'error',
        content: offline ? '📡 Sin conexión a internet. Revísala y pulsa Reintentar.' : 'Ups, la IA está ocupada. Inténtalo de nuevo'
      });
    }).then(function () {
      try { var th = document.getElementById('thinkingMsg'); if (th) th.remove(); } catch (e) { /* nada */ }
      setBusy(false);
      if (state.currentId === chatId) renderChat();
      renderChatList();
    });
  }

  function retryChat(errorMsgId) {
    if (state.chatBusy) return;
    if (!isOnline()) { toast('📡 Sigues sin conexión'); return; }
    var chat = currentChat();
    removeMessage(chat, errorMsgId);
    askAi(chat);
  }

  function setBusy(b) {
    state.chatBusy = b;
    updateComposer();
  }

  // ---------------------------------------------------------------
  // Imágenes: cola (nunca dos peticiones a la vez)
  // ---------------------------------------------------------------
  var queue = { jobs: [], running: false, nextAt: 0 };
  queue.nextAt = Number(store.get(KEYS.nextImageAt, 0)) || 0;
  if (queue.nextAt > Date.now() + CONFIG.IMAGE_INTERVAL_MS * 3) queue.nextAt = 0;

  function setNextImageAt(t) {
    queue.nextAt = t;
    store.set(KEYS.nextImageAt, t);
  }

  function sanitizePrompt(p) {
    return cleanText(p, 900).replace(/[\/\\#?%]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function styleSuffix(styleId) {
    var s = STYLES.filter(function (x) { return x.id === styleId; })[0];
    return s ? s.suffix : '';
  }
  function buildImageUrl(msg) {
    var prompt = sanitizePrompt(msg.prompt + styleSuffix(msg.style));
    return CONFIG.IMAGE_URL + encodeURIComponent(prompt) +
      '?width=' + msg.w + '&height=' + msg.h + '&nologo=true&safe=true&seed=' + msg.seed;
  }

  function createImageMessage(chat, prompt, text) {
    var f = FORMATS[state.format] || FORMATS.square;
    var msg = addMessage(chat, {
      role: 'assistant', type: 'image',
      prompt: prompt, text: text || '',
      format: state.format, w: f.w, h: f.h,
      style: profileValue('style', 'none'),
      seed: randomSeed(), status: 'queued'
    });
    enqueueImage(chat.id, msg.id);
    return msg;
  }

  function paintNow() {
    var text = cleanText($('input').value, 900).trim();
    if (!text) {
      toast('✏️ Escribe qué quieres que dibuje');
      try { $('input').focus(); } catch (e) { /* nada */ }
      return;
    }
    if (state.chatBusy) return;
    var chat = currentChat();
    addMessage(chat, { role: 'user', type: 'text', content: text, paint: true });
    $('input').value = '';
    autoGrow();
    createImageMessage(chat, text, '');
    renderChat();
    renderChatList();
    if (!isOnline()) toast('📡 Sin conexión: la imagen empezará al volver internet', 3500);
  }

  function enqueueImage(chatId, msgId) {
    for (var i = 0; i < queue.jobs.length; i++) if (queue.jobs[i].msgId === msgId) return;
    queue.jobs.push({ chatId: chatId, msgId: msgId });
    state.runtime[msgId] = { phase: 'queued' };
    runQueue();
  }

  function runQueue() {
    if (queue.running) return;
    queue.running = true;
    (function next() {
      if (!queue.jobs.length) { queue.running = false; return; }
      var job = queue.jobs[0];
      processImageJob(job).catch(function (e) { console.error(e); }).then(function () {
        queue.jobs.shift();
        delete state.runtime[job.msgId];
        next();
      });
    })();
  }

  function fetchImage(url) {
    return fetchWithTimeout(url, { method: 'GET', binary: true }).then(function (res) {
      if (!res.ok) return errorFromResponse(res).then(function (e) { throw e; });
      var ct = (res.headers.get('Content-Type') || '').toLowerCase();
      if (ct && ct.indexOf('image/') !== 0) throw new ApiError('bad', 'No es una imagen');
      return res.blob();
    }).then(function (blob) {
      if (!blob || blob.size < 1024) throw new ApiError('bad', 'Imagen vacía');
      return blob;
    });
  }

  function processImageJob(job) {
    var attempt = 0;
    var rateWaits = 0;
    var rt = state.runtime[job.msgId] || (state.runtime[job.msgId] = {});
    function msg() { return findMsg(job.chatId, job.msgId); }

    function waitTurn(minUntil) {
      return new Promise(function (resolve) {
        (function check() {
          if (!msg()) return resolve(false); // se borró el chat
          var until = Math.max(queue.nextAt, minUntil || 0);
          if (!isOnline()) { rt.phase = 'offline'; updateImageCard(job.msgId); return setTimeout(check, 1000); }
          if (Date.now() < until) { rt.phase = 'waiting'; rt.until = until; updateImageCard(job.msgId); return setTimeout(check, 500); }
          resolve(true);
        })();
      });
    }

    function tryOnce(minUntil) {
      return waitTurn(minUntil).then(function (ok) {
        var m = msg();
        if (!ok || !m) return 'gone';
        m.status = 'loading';
        rt.phase = 'loading';
        rt.startedAt = Date.now();
        rt.attempt = attempt;
        updateImageCard(job.msgId);
        return fetchImage(buildImageUrl(m)).then(function (blob) {
          setNextImageAt(Date.now() + CONFIG.IMAGE_INTERVAL_MS);
          var mm = msg();
          if (!mm) return 'gone';
          var imageId = 'img_' + uid();
          return imgDB.put(imageId, blob).then(function () {
            mm.imageId = imageId;
            mm.status = 'done';
            mm.interrupted = false;
            state.gallery.unshift({ id: imageId, prompt: mm.prompt, w: mm.w, h: mm.h, createdAt: Date.now() });
            saveGallery();
            saveChats();
            updateImageCard(job.msgId);
            return 'done';
          });
        }).catch(function (err) {
          var e = err instanceof ApiError ? err : new ApiError('http', String(err && err.message));
          logIssue('image', e);
          if (e.kind === 'offline') return tryOnce(0); // esperar a que vuelva internet sin gastar reintentos
          if (e.kind === 'rate') {
            // Límite del plan gratis: esperamos el turno que indica el servidor sin gastar reintentos
            setNextImageAt(Date.now() + e.waitMs);
            rateWaits++;
            if (rateWaits <= CONFIG.MAX_RATE_WAITS) return tryOnce(0);
          } else {
            setNextImageAt(Date.now() + CONFIG.IMAGE_INTERVAL_MS);
          }
          attempt++;
          if (attempt > CONFIG.MAX_RETRIES) throw e;
          rt.note = 'Reintento ' + attempt + ' de ' + CONFIG.MAX_RETRIES;
          var backoff = Date.now() + 5000 * Math.pow(2, attempt - 1); // 5 s, 10 s, 20 s
          return tryOnce(backoff);
        });
      });
    }

    return tryOnce(0).catch(function () {
      var m = msg();
      if (m) {
        m.status = 'error';
        saveChats();
        updateImageCard(job.msgId);
      }
    });
  }

  function regenerate(chatId, msgId) {
    var m = findMsg(chatId, msgId);
    if (!m) return;
    if (m.status === 'queued' || m.status === 'loading') return;
    m.seed = randomSeed();
    m.status = 'queued';
    m.interrupted = false;
    m.hidden = false;
    saveChats();
    enqueueImage(chatId, msgId);
    updateImageCard(msgId);
  }

  // Cada segundo actualizamos las cuentas atrás visibles
  setInterval(function () {
    try {
      queue.jobs.forEach(function (j) {
        var rt = state.runtime[j.msgId];
        if (rt && (rt.phase === 'waiting' || rt.phase === 'loading' || rt.phase === 'queued')) updateSkeleton(j.msgId);
      });
    } catch (e) { /* nada */ }
  }, 1000);

  // ---------------------------------------------------------------
  // Guardar y compartir
  // ---------------------------------------------------------------
  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      try {
        var r = new FileReader();
        r.onload = function () { resolve(String(r.result).split(',')[1] || ''); };
        r.onerror = function () { reject(r.error); };
        r.readAsDataURL(blob);
      } catch (e) { reject(e); }
    });
  }
  function extFor(type) { return /png/.test(type) ? 'png' : (/webp/.test(type) ? 'webp' : 'jpg'); }

  function saveToDevice(imageId) {
    return imgDB.get(imageId).then(function (blob) {
      if (!blob) { toast('No encuentro esa imagen. Prueba a regenerarla'); return; }
      var type = blob.type || 'image/jpeg';
      var name = 'ChatIA_' + Date.now() + '.' + extFor(type);
      var tools = plugin('ImageTools');
      if (tools) {
        return blobToBase64(blob).then(function (b64) {
          return tools.saveImage({ data: b64, fileName: name, mimeType: type });
        }).then(function () {
          toast('✅ Guardada en tu galería (Imágenes › Chat IA)');
        }).catch(function (e) {
          var msg = String((e && e.message) || '');
          toast(/permis/i.test(msg) ? 'Necesito permiso para guardar la imagen' : 'No se pudo guardar la imagen');
        });
      }
      return getImageUrl(imageId).then(function (url) {
        var a = document.createElement('a');
        a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        toast('✅ Imagen descargada');
      });
    }).catch(function () { toast('No se pudo guardar la imagen'); });
  }

  function shareImage(imageId, prompt) {
    var text = 'Creada con Chat IA 🎨';
    return imgDB.get(imageId).then(function (blob) {
      if (!blob) { toast('No encuentro esa imagen. Prueba a regenerarla'); return; }
      var type = blob.type || 'image/jpeg';
      var name = 'ChatIA_' + Date.now() + '.' + extFor(type);
      var tools = plugin('ImageTools');
      if (tools) {
        return blobToBase64(blob).then(function (b64) {
          return tools.shareImage({ data: b64, fileName: name, mimeType: type, text: text });
        }).catch(function () { toast('No se pudo compartir'); });
      }
      try {
        var file = new File([blob], name, { type: type });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          return navigator.share({ files: [file], text: text }).catch(function () { /* cancelado */ });
        }
      } catch (e) { /* sin soporte */ }
      return saveToDevice(imageId);
    }).catch(function () { toast('No se pudo compartir'); });
  }

  function copyText(text) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        toast('📋 Copiado');
      } catch (e) { toast('No se pudo copiar'); }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { toast('📋 Copiado'); }, fallback);
      } else fallback();
    } catch (e) { fallback(); }
  }

  function openExternal(url) {
    try {
      var a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { toast('No se pudo abrir el enlace'); }
  }

  // ---------------------------------------------------------------
  // Reportar contenido (requisito de Google Play para apps con IA)
  // ---------------------------------------------------------------
  function reportContent(chatId, msgId) {
    var m = findMsg(chatId, msgId);
    if (!m) return;
    var chosen = REPORT_REASONS[0];
    openModal({
      title: 'Reportar contenido',
      text: '¿Qué problema tiene esta respuesta? La ocultaremos de tu chat.',
      build: function (card) {
        var box = document.createElement('div');
        box.className = 'chips';
        box.setAttribute('role', 'radiogroup');
        REPORT_REASONS.forEach(function (r, i) {
          var b = document.createElement('button');
          b.type = 'button'; b.className = 'chip'; b.textContent = r;
          b.setAttribute('role', 'radio');
          b.setAttribute('aria-checked', i === 0 ? 'true' : 'false');
          b.addEventListener('click', function () {
            chosen = r;
            Array.prototype.forEach.call(box.children, function (c) { c.setAttribute('aria-checked', c === b ? 'true' : 'false'); });
          });
          box.appendChild(b);
        });
        card.appendChild(box);
        var note = document.createElement('p');
        note.className = 'set-note';
        note.style.marginTop = '12px';
        note.textContent = 'Si quieres, también puedes enviarnos el informe por email para mejorar la app.';
        card.appendChild(note);
      },
      buttons: [
        { label: 'Cancelar', cls: 'btn-ghost' },
        {
          label: 'Reportar', cls: 'btn-primary', onClick: function () {
            m.hidden = true;
            m.report = { reason: chosen, at: Date.now() };
            saveChats();
            var reports = store.get(KEYS.reports, []);
            if (!Array.isArray(reports)) reports = [];
            var sample = m.type === 'image' ? m.prompt : String(m.content || '').slice(0, 500);
            reports.unshift({ reason: chosen, at: Date.now(), type: m.type, sample: sample });
            store.set(KEYS.reports, reports.slice(0, 50));
            replaceMessageEl(m, chatId);
            setTimeout(function () {
              openModal({
                title: 'Gracias por avisar',
                text: 'Hemos ocultado ese contenido. ¿Quieres enviarnos el informe por email?',
                buttons: [
                  { label: 'No, gracias', cls: 'btn-ghost' },
                  {
                    label: 'Enviar email', cls: 'btn-primary', onClick: function () {
                      var body = 'Motivo: ' + chosen + '\nTipo: ' + (m.type === 'image' ? 'imagen' : 'texto') + '\nContenido: ' + sample + '\n\nVersión: ' + CONFIG.VERSION;
                      openExternal('mailto:' + CONFIG.CONTACT_EMAIL + '?subject=' + encodeURIComponent('Reporte de contenido - Chat IA') + '&body=' + encodeURIComponent(body));
                    }
                  }
                ]
              });
            }, 50);
          }
        }
      ]
    });
  }

  // ---------------------------------------------------------------
  // Render del chat
  // ---------------------------------------------------------------
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function renderChat() {
    try {
      var chat = getChat(state.currentId);
      var list = $('messages');
      list.textContent = '';
      var has = chat && chat.messages.length > 0;
      $('emptyState').hidden = !!has;
      if (has) {
        chat.messages.forEach(function (m) {
          try { list.appendChild(renderMessage(m, chat.id)); } catch (e) { console.error(e); }
        });
      }
      if (state.chatBusy && state.busyChatId === state.currentId) renderThinking();
      scrollToBottom(true);
    } catch (e) {
      console.error(e);
    }
  }

  function replaceMessageEl(m, chatId) {
    if (chatId !== state.currentId) return;
    var old = document.querySelector('[data-msg="' + m.id + '"]');
    var neu = renderMessage(m, chatId);
    if (old && old.parentNode) old.parentNode.replaceChild(neu, old);
  }

  function renderMessage(m, chatId) {
    var wrap = el('div', 'msg ' + (m.role === 'user' ? 'user' : 'ai'));
    wrap.setAttribute('data-msg', m.id);

    if (m.hidden) {
      wrap.appendChild(el('div', 'bubble hidden-content', '🚩 Contenido reportado y ocultado.'));
      if (m.type === 'image') {
        var acts0 = el('div', 'msg-actions');
        var regen0 = el('button', 'mini-btn', '🔄 Crear otra');
        regen0.type = 'button';
        regen0.addEventListener('click', function () { regenerate(chatId, m.id); });
        acts0.appendChild(regen0);
        wrap.appendChild(acts0);
      }
      return wrap;
    }

    if (m.role === 'user') {
      wrap.appendChild(el('div', 'bubble', (m.paint ? '🎨 ' : '') + m.content));
      return wrap;
    }

    if (m.type === 'error') {
      var b = el('div', 'bubble error');
      b.appendChild(el('div', null, m.content));
      var retry = el('button', 'btn btn-primary retry-btn', '🔄 Reintentar');
      retry.type = 'button';
      retry.addEventListener('click', function () { retryChat(m.id); });
      if (state.chatBusy) retry.disabled = true;
      b.appendChild(retry);
      wrap.appendChild(b);
      return wrap;
    }

    if (m.type === 'image') {
      if (m.text) {
        var tb = el('div', 'bubble');
        tb.innerHTML = renderMarkdown(m.text); // seguro: renderMarkdown escapa todo el texto
        tb.style.marginBottom = '8px';
        wrap.appendChild(tb);
      }
      wrap.appendChild(renderImageCard(m, chatId));
      return wrap;
    }

    // Texto de la IA
    var bubble = el('div', 'bubble');
    bubble.innerHTML = renderMarkdown(m.content); // seguro: todo se escapa antes de dar formato
    if (Array.isArray(m.sources) && m.sources.length) bubble.appendChild(renderSources(m.sources));
    wrap.appendChild(bubble);
    var acts = el('div', 'msg-actions');
    var copy = el('button', 'mini-btn', '📋 Copiar');
    copy.type = 'button';
    copy.addEventListener('click', function () { copyText(m.content); });
    var rep = el('button', 'mini-btn', '🚩 Reportar');
    rep.type = 'button';
    rep.addEventListener('click', function () { reportContent(chatId, m.id); });
    acts.appendChild(copy);
    acts.appendChild(rep);
    wrap.appendChild(acts);
    return wrap;
  }

  function renderSources(sources) {
    var box = el('div', 'sources');
    box.appendChild(el('div', 'sources-title', '🌐 Fuentes'));
    var list = el('div', 'sources-list');
    sources.slice(0, 8).forEach(function (s) {
      var url = safeHttpsUrl(s.url);
      if (!url) return;
      var a = el('a', 'source-chip');
      a.href = url;
      a.setAttribute('rel', 'noopener');
      a.appendChild(el('span', 'source-n', String(s.n)));
      a.appendChild(el('span', 'source-t', (s.source ? s.source + ' · ' : '') + s.title));
      a.addEventListener('click', function (e) { e.preventDefault(); openExternal(url); });
      list.appendChild(a);
    });
    box.appendChild(list);
    return box;
  }

  function renderImageCard(m, chatId) {
    var card = el('div', 'img-card');
    card.setAttribute('data-card', m.id);
    var frame = el('div', 'img-frame');
    frame.style.aspectRatio = m.w + ' / ' + m.h;
    card.appendChild(frame);

    var actions = el('div', 'img-actions');
    function action(icon, label, fn, disabled) {
      var b = el('button');
      b.type = 'button';
      b.appendChild(el('span', null, icon));
      b.appendChild(document.createTextNode(label));
      b.disabled = !!disabled;
      b.addEventListener('click', fn);
      actions.appendChild(b);
      return b;
    }
    var done = m.status === 'done' && m.imageId;
    var busy = m.status === 'queued' || m.status === 'loading';

    if (done) {
      var img = el('img');
      img.alt = m.prompt;
      img.decoding = 'async';
      frame.appendChild(skeletonEl('Cargando…'));
      getImageUrl(m.imageId).then(function (url) {
        if (!url) {
          frame.textContent = '';
          var miss = el('div', 'img-error');
          miss.appendChild(el('div', null, '🖼️ Esta imagen ya no está guardada.'));
          frame.appendChild(miss);
          return;
        }
        img.onload = function () { var sk = frame.querySelector('.skeleton'); if (sk) sk.remove(); };
        img.onerror = function () { frame.textContent = ''; var er = el('div', 'img-error'); er.appendChild(el('div', null, '🖼️ No se pudo mostrar la imagen.')); frame.appendChild(er); };
        img.src = url;
        img.addEventListener('click', function () { openViewer(m.imageId, m.prompt, chatId, m.id); });
        frame.appendChild(img);
      });
    } else if (m.status === 'error') {
      var er = el('div', 'img-error');
      er.appendChild(el('div', null, m.interrupted ? '⏸️ La imagen no llegó a terminarse.' : 'Ups, la IA está ocupada. Inténtalo de nuevo'));
      var rb = el('button', 'btn btn-primary', '🔄 Reintentar');
      rb.type = 'button';
      rb.addEventListener('click', function () { regenerate(chatId, m.id); });
      er.appendChild(rb);
      frame.appendChild(er);
    } else {
      frame.appendChild(skeletonEl(''));
    }

    var meta = el('div', 'img-meta', m.prompt);
    card.appendChild(meta);

    action('⬇️', 'Guardar', function () { saveToDevice(m.imageId); }, !done);
    action('📤', 'Compartir', function () { shareImage(m.imageId, m.prompt); }, !done);
    action('🔄', 'Otra', function () { regenerate(chatId, m.id); }, busy);
    action('🚩', 'Reportar', function () { reportContent(chatId, m.id); }, busy);
    card.appendChild(actions);

    if (busy) setTimeout(function () { updateSkeleton(m.id); }, 0);
    return card;
  }

  function skeletonEl(label) {
    var sk = el('div', 'skeleton');
    sk.appendChild(el('div', 'sk-icon', '🎨'));
    sk.appendChild(el('div', 'sk-count', ''));
    sk.appendChild(el('div', 'sk-label', label || 'Preparando…'));
    return sk;
  }

  // Texto de la cuenta atrás amable dentro del esqueleto
  function updateSkeleton(msgId) {
    var card = document.querySelector('[data-card="' + msgId + '"]');
    if (!card) return;
    var sk = card.querySelector('.skeleton');
    if (!sk) return;
    var count = sk.querySelector('.sk-count');
    var label = sk.querySelector('.sk-label');
    var rt = state.runtime[msgId] || {};
    var pos = -1;
    for (var i = 0; i < queue.jobs.length; i++) if (queue.jobs[i].msgId === msgId) { pos = i; break; }
    var note = rt.note ? ' · ' + rt.note : '';
    if (rt.phase === 'offline') {
      count.textContent = '📡';
      label.textContent = 'Esperando conexión a internet…';
    } else if (rt.phase === 'loading') {
      var secs = Math.floor((Date.now() - (rt.startedAt || Date.now())) / 1000);
      count.textContent = secs + ' s';
      label.textContent = (secs < 12 ? 'Creando tu imagen…' : 'Ya casi está, la IA gratis a veces tarda unos segundos…') + note;
    } else if (rt.phase === 'waiting' && pos === 0) {
      var left = Math.max(0, Math.ceil((rt.until - Date.now()) / 1000));
      count.textContent = left + ' s';
      label.textContent = 'La IA gratis crea 1 imagen cada poco. Empieza en ' + left + ' s ☕' + note;
    } else if (pos > 0) {
      var firstWait = Math.max(0, Math.ceil((queue.nextAt - Date.now()) / 1000));
      var eta = firstWait + pos * Math.round(CONFIG.IMAGE_INTERVAL_MS / 1000);
      count.textContent = '#' + (pos + 1);
      label.textContent = 'En la cola · unos ' + eta + ' s';
    } else {
      count.textContent = '';
      label.textContent = 'Preparando…';
    }
  }

  function updateImageCard(msgId) {
    try {
      var chat = getChat(state.currentId);
      if (!chat) return;
      var m = null;
      for (var i = 0; i < chat.messages.length; i++) if (chat.messages[i].id === msgId) { m = chat.messages[i]; break; }
      if (!m) return;
      var card = document.querySelector('[data-card="' + msgId + '"]');
      var stillBusy = m.status === 'queued' || m.status === 'loading';
      // Si sigue cargando y ya hay esqueleto, solo actualizamos el texto (sin parpadeos)
      if (card && stillBusy && card.querySelector('.skeleton')) {
        var btns = card.querySelectorAll('.img-actions button');
        if (btns[2]) btns[2].disabled = true;
        if (btns[3]) btns[3].disabled = true;
        updateSkeleton(msgId);
        return;
      }
      var nearBottom = isNearBottom();
      replaceMessageEl(m, chat.id);
      if (nearBottom) scrollToBottom();
    } catch (e) { console.error(e); }
  }

  function renderThinking() {
    var existing = document.getElementById('thinkingMsg');
    if (existing) return existing;
    var wrap = el('div', 'msg ai');
    wrap.id = 'thinkingMsg';
    var b = el('div', 'bubble');
    var t = el('div', 'thinking');
    var dots = el('span', 'dots');
    dots.appendChild(el('i')); dots.appendChild(el('i')); dots.appendChild(el('i'));
    t.appendChild(dots);
    t.appendChild(el('span', null, 'Pensando…'));
    b.appendChild(t);
    b.appendChild(el('span', 'thinking-note', ''));
    wrap.appendChild(b);
    $('messages').appendChild(wrap);
    $('emptyState').hidden = true;
    scrollToBottom();
    return wrap;
  }

  function isNearBottom() {
    var c = $('chat');
    return c.scrollHeight - c.scrollTop - c.clientHeight < 160;
  }
  function scrollToBottom(instant) {
    var c = $('chat');
    requestAnimationFrame(function () {
      try {
        if (instant) { c.style.scrollBehavior = 'auto'; c.scrollTop = c.scrollHeight; c.style.scrollBehavior = ''; }
        else c.scrollTop = c.scrollHeight;
      } catch (e) { /* nada */ }
    });
  }

  function renderEmpty() {
    var nick = profileValue('nickname', '');
    var title = $('emptyTitle');
    title.textContent = '';
    if (nick) {
      title.appendChild(document.createTextNode('¡Hola, '));
      title.appendChild(el('span', 'grad-text', nick));
      title.appendChild(document.createTextNode('!'));
    } else {
      title.appendChild(document.createTextNode('¡Hola! '));
      title.appendChild(el('span', 'grad-text', '¿Qué creamos hoy?'));
    }
    var box = $('suggestions');
    box.textContent = '';
    SUGGESTIONS.forEach(function (s) {
      var b = el('button', 'suggestion');
      b.type = 'button';
      b.appendChild(el('span', 's-emoji', s.emoji));
      b.appendChild(document.createTextNode(s.text));
      b.addEventListener('click', function () { sendMessage(s.text); });
      box.appendChild(b);
    });
  }

  // ---------------------------------------------------------------
  // Compositor
  // ---------------------------------------------------------------
  function autoGrow() {
    var ta = $('input');
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 140) + 'px';
    updateComposer();
  }
  function updateComposer() {
    var empty = !$('input').value.trim();
    $('sendBtn').disabled = state.chatBusy || empty;
    $('paintBtn').disabled = state.chatBusy;
    Array.prototype.forEach.call(document.querySelectorAll('.retry-btn'), function (b) { b.disabled = state.chatBusy; });
  }
  function renderSearchToggle() {
    var b = $('searchToggle');
    if (!b) return;
    b.setAttribute('aria-pressed', state.webSearch ? 'true' : 'false');
    $('input').placeholder = state.webSearch ? 'Pregunta y busco en Internet…' : 'Escribe un mensaje…';
  }
  function renderFormats() {
    Array.prototype.forEach.call(document.querySelectorAll('.format-chip[data-format]'), function (b) {
      b.setAttribute('aria-checked', b.getAttribute('data-format') === state.format ? 'true' : 'false');
    });
  }

  // ---------------------------------------------------------------
  // Menú lateral y lista de chats
  // ---------------------------------------------------------------
  function openDrawer() {
    renderChatList();
    $('drawer').classList.add('open');
    $('drawer').setAttribute('aria-hidden', 'false');
    $('scrim').hidden = false;
  }
  function closeDrawer() {
    $('drawer').classList.remove('open');
    $('drawer').setAttribute('aria-hidden', 'true');
    $('scrim').hidden = true;
  }
  function isDrawerOpen() { return $('drawer').classList.contains('open'); }

  function renderChatList() {
    try {
      var nick = profileValue('nickname', '');
      $('drawerName').textContent = nick ? 'Hola, ' + nick : 'Hola 👋';
      $('drawerAvatar').textContent = nick ? nick.trim().charAt(0).toUpperCase() : '🙂';
      var ul = $('chatList');
      ul.textContent = '';
      var chats = state.chats.filter(function (c) { return c.messages.length > 0; })
        .sort(function (a, b) { return b.updatedAt - a.updatedAt; });
      if (!chats.length) {
        ul.appendChild(el('li', 'chat-list-empty', 'Aquí aparecerán tus conversaciones.'));
        return;
      }
      chats.forEach(function (c) {
        var li = el('li', 'chat-item' + (c.id === state.currentId ? ' active' : ''));
        var b = el('button', 'chat-item-btn');
        b.type = 'button';
        b.appendChild(el('span', 'chat-item-title', c.title || 'Chat'));
        b.appendChild(el('span', 'chat-item-date', formatDate(c.updatedAt)));
        b.addEventListener('click', function () { switchChat(c.id); closeDrawer(); });
        var del = el('button', 'chat-item-del', '🗑️');
        del.type = 'button';
        del.setAttribute('aria-label', 'Borrar chat');
        del.addEventListener('click', function () {
          openModal({
            title: '¿Borrar este chat?',
            text: 'Se borrará la conversación. Las imágenes seguirán en tu galería.',
            buttons: [
              { label: 'Cancelar', cls: 'btn-ghost' },
              { label: 'Borrar', cls: 'btn-danger', onClick: function () { deleteChat(c.id); } }
            ]
          });
        });
        li.appendChild(b);
        li.appendChild(del);
        ul.appendChild(li);
      });
    } catch (e) { console.error(e); }
  }

  function newChat() {
    var cur = getChat(state.currentId);
    if (!cur || cur.messages.length > 0) {
      var c = { id: uid(), title: 'Nuevo chat', createdAt: Date.now(), updatedAt: Date.now(), messages: [] };
      state.chats.unshift(c);
      state.currentId = c.id;
    }
    // Quitamos de la cola las imágenes de chats vacíos (no debería haber)
    saveChats();
    removeThinkingIfOther();
    renderChat();
    renderChatList();
    closeDrawer();
  }
  function switchChat(id) {
    if (!getChat(id)) return;
    // Quitamos chats vacíos que no se usan
    state.chats = state.chats.filter(function (c) { return c.messages.length > 0 || c.id === id; });
    state.currentId = id;
    saveChats();
    removeThinkingIfOther();
    renderChat();
  }
  function removeThinkingIfOther() {
    var t = document.getElementById('thinkingMsg');
    if (t && state.busyChatId !== state.currentId) t.remove();
  }
  function deleteChat(id) {
    state.chats = state.chats.filter(function (c) { return c.id !== id; });
    queue.jobs = queue.jobs.filter(function (j, i) { return i === 0 || j.chatId !== id; });
    if (state.currentId === id) state.currentId = null;
    saveChats();
    renderChat();
    renderChatList();
    toast('Chat borrado');
  }

  // ---------------------------------------------------------------
  // Galería y visor
  // ---------------------------------------------------------------
  var openSheets = [];
  function openSheet(id) {
    $(id).hidden = false;
    if (openSheets.indexOf(id) < 0) openSheets.push(id);
  }
  function closeSheet(id) {
    $(id).hidden = true;
    openSheets = openSheets.filter(function (s) { return s !== id; });
  }

  function openGallery() {
    closeDrawer();
    renderGallery();
    openSheet('gallery');
  }
  function renderGallery() {
    var grid = $('galleryGrid');
    grid.textContent = '';
    var items = state.gallery;
    $('galleryEmpty').hidden = items.length > 0;
    grid.hidden = items.length === 0;
    $('galleryCount').textContent = items.length ? items.length + (items.length === 1 ? ' imagen' : ' imágenes') : '';
    items.forEach(function (it) {
      var b = el('button', 'g-item');
      b.type = 'button';
      b.setAttribute('aria-label', 'Ver imagen: ' + it.prompt);
      grid.appendChild(b);
      getImageUrl(it.id).then(function (url) {
        if (!url) { b.appendChild(el('div', 'img-error', '🖼️')); return; }
        var img = el('img');
        img.alt = '';
        img.loading = 'lazy';
        img.src = url;
        b.appendChild(img);
      });
      b.addEventListener('click', function () { openViewer(it.id, it.prompt); });
    });
  }

  var viewerState = null;
  function openViewer(imageId, prompt, chatId, msgId) {
    getImageUrl(imageId).then(function (url) {
      if (!url) { toast('No encuentro esa imagen'); return; }
      viewerState = { imageId: imageId, chatId: chatId, msgId: msgId };
      $('viewerImg').src = url;
      $('viewerImg').alt = prompt || '';
      $('viewerPrompt').textContent = prompt || '';
      var acts = $('viewerActions');
      acts.textContent = '';
      function btn(label, cls, fn) {
        var b = el('button', 'btn ' + cls, label);
        b.type = 'button';
        b.addEventListener('click', fn);
        acts.appendChild(b);
      }
      btn('⬇️ Guardar', 'btn-primary', function () { saveToDevice(imageId); });
      btn('📤 Compartir', 'btn-ghost', function () { shareImage(imageId, prompt); });
      btn('📋 Copiar idea', 'btn-ghost', function () { copyText(prompt || ''); });
      btn('🗑️ Borrar', 'btn-danger', function () {
        openModal({
          title: '¿Borrar esta imagen?',
          text: 'Desaparecerá de la galería de la app. Si ya la guardaste en el móvil, allí seguirá.',
          buttons: [
            { label: 'Cancelar', cls: 'btn-ghost' },
            { label: 'Borrar', cls: 'btn-danger', onClick: function () { deleteImage(imageId); closeViewer(); } }
          ]
        });
      });
      $('viewer').hidden = false;
    });
  }
  function closeViewer() { $('viewer').hidden = true; viewerState = null; }

  function deleteImage(imageId) {
    state.gallery = state.gallery.filter(function (g) { return g.id !== imageId; });
    saveGallery();
    imgDB.del(imageId);
    dropImageUrl(imageId);
    renderGallery();
    renderChat();
    toast('Imagen borrada');
  }

  // ---------------------------------------------------------------
  // Ajustes
  // ---------------------------------------------------------------
  function openSettings() {
    closeDrawer();
    renderSettings();
    openSheet('settings');
  }
  function saveProfile() {
    if (!store.set(KEYS.profile, state.profile)) toast('No se pudieron guardar los ajustes');
  }
  function group(title) {
    var g = el('div', 'set-group');
    g.appendChild(el('h3', null, title));
    return g;
  }
  function renderSettings() {
    var body = $('settingsBody');
    body.textContent = '';
    var p = state.profile || {};

    var g1 = group('Tu apodo');
    var inp = el('input', 'field');
    inp.type = 'text'; inp.maxLength = 24; inp.value = p.nickname || ''; inp.placeholder = 'Tu apodo';
    inp.addEventListener('change', function () {
      state.profile.nickname = cleanText(inp.value, 24).trim();
      saveProfile(); renderEmpty(); renderChatList(); toast('✅ Apodo guardado');
    });
    g1.appendChild(inp);
    g1.appendChild(el('p', 'set-note', 'Solo se guarda en este móvil. No se envía a ningún sitio.'));
    body.appendChild(g1);

    var g2 = group('Tus intereses');
    g2.appendChild(interestChips(p.interests || [], function (list) { state.profile.interests = list; saveProfile(); }));
    body.appendChild(g2);

    var g3 = group('Respuestas');
    g3.appendChild(optionList(LENGTHS, p.length || 'balanced', function (id) { state.profile.length = id; saveProfile(); }));
    body.appendChild(g3);

    var g4 = group('Estilo de imagen favorito');
    g4.appendChild(optionList(STYLES, p.style || 'none', function (id) { state.profile.style = id; saveProfile(); }));
    g4.appendChild(el('p', 'set-note', 'Las imágenes las crea una IA gratis (Pollinations.ai). Pueden tardar unos segundos y llevan una pequeña marca de agua.'));
    body.appendChild(g4);

    var g5 = group('Información');
    var links = el('div', 'set-links');
    var priv = el('a', null, '🔒 Política de privacidad');
    priv.href = '#';
    priv.addEventListener('click', function (e) { e.preventDefault(); openPrivacy(); });
    links.appendChild(priv);
    var mail = el('a', null, '✉️ Contactar o reportar un problema');
    mail.href = '#';
    mail.addEventListener('click', function (e) {
      e.preventDefault();
      openExternal('mailto:' + CONFIG.CONTACT_EMAIL + '?subject=' + encodeURIComponent('Chat IA - Ayuda'));
    });
    links.appendChild(mail);
    g5.appendChild(links);
    g5.appendChild(el('p', 'set-note', 'Chat IA ' + CONFIG.VERSION + ' · Sin registro · Sin pagos'));
    body.appendChild(g5);

    var g6 = group('Tus datos');
    var b1 = el('button', 'btn btn-ghost btn-block', '🗑️ Borrar todos los chats');
    b1.type = 'button';
    b1.addEventListener('click', function () {
      openModal({
        title: '¿Borrar todos los chats?', text: 'No se puede deshacer. Tu galería no se borra.',
        buttons: [{ label: 'Cancelar' }, {
          label: 'Borrar', cls: 'btn-danger', onClick: function () {
            state.chats = []; state.currentId = null; queue.jobs = queue.jobs.slice(0, 1);
            saveChats(); renderChat(); renderChatList(); toast('Chats borrados');
          }
        }]
      });
    });
    var b2 = el('button', 'btn btn-danger btn-block', '⚠️ Borrar todo y empezar de cero');
    b2.type = 'button';
    b2.style.marginTop = '10px';
    b2.addEventListener('click', function () {
      openModal({
        title: '¿Borrar todos los datos?', text: 'Se borrarán chats, imágenes y ajustes de este móvil.',
        buttons: [{ label: 'Cancelar' }, {
          label: 'Borrar todo', cls: 'btn-danger', onClick: function () {
            Object.keys(KEYS).forEach(function (k) { store.remove(KEYS[k]); });
            imgDB.clear().then(function () { location.reload(); }, function () { location.reload(); });
          }
        }]
      });
    });
    g6.appendChild(b1);
    g6.appendChild(b2);
    body.appendChild(g6);
  }

  function openPrivacy() {
    openModal({
      title: '🔒 Privacidad',
      build: function (card) {
        var items = [
          'No pedimos registro ni recogemos datos personales.',
          'Tus chats, tu apodo y tus imágenes se guardan solo en este móvil.',
          'Para responderte, el texto que escribes se envía a Pollinations.ai, el servicio de IA gratuito que genera las respuestas y las imágenes.',
          'Si usas la búsqueda en Internet (🌐), las palabras clave de tu pregunta se envían a Google Noticias y Wikipedia para encontrar resultados.',
          'No escribas datos personales ni sensibles en el chat.',
          'Puedes borrarlo todo desde Ajustes cuando quieras.'
        ];
        var ul = el('ul');
        ul.style.cssText = 'color:var(--text-2);padding-left:20px;margin:0 0 12px;font-size:15px';
        items.forEach(function (t) { ul.appendChild(el('li', null, t)); });
        card.appendChild(ul);
        var a = el('a', null, 'Leer la política completa');
        a.href = '#';
        a.addEventListener('click', function (e) { e.preventDefault(); openExternal(CONFIG.PRIVACY_URL); });
        card.appendChild(a);
      },
      buttons: [{ label: 'Entendido', cls: 'btn-primary' }]
    });
  }

  function interestChips(selected, onChange) {
    var box = el('div', 'chips');
    var list = selected.slice();
    INTERESTS.forEach(function (it) {
      var b = el('button', 'chip', it.label);
      b.type = 'button';
      b.setAttribute('aria-pressed', list.indexOf(it.id) >= 0 ? 'true' : 'false');
      b.addEventListener('click', function () {
        var i = list.indexOf(it.id);
        if (i >= 0) list.splice(i, 1); else list.push(it.id);
        b.setAttribute('aria-pressed', i >= 0 ? 'false' : 'true');
        onChange(list.slice());
      });
      box.appendChild(b);
    });
    return box;
  }
  function optionList(items, selectedId, onChange) {
    var box = el('div', 'options');
    box.setAttribute('role', 'radiogroup');
    items.forEach(function (it) {
      var b = el('button', 'option');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', it.id === selectedId ? 'true' : 'false');
      b.appendChild(el('span', 'o-emoji', it.emoji));
      var txt = el('span');
      txt.appendChild(el('span', 'o-title', it.title));
      txt.appendChild(el('span', 'o-sub', it.sub));
      b.appendChild(txt);
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(box.children, function (c) { c.setAttribute('aria-checked', c === b ? 'true' : 'false'); });
        onChange(it.id);
      });
      box.appendChild(b);
    });
    return box;
  }

  // ---------------------------------------------------------------
  // Bienvenida con preguntas (apodo, intereses, respuestas, estilo)
  // ---------------------------------------------------------------
  var ob = { step: 0, data: { nickname: '', interests: [], length: 'balanced', style: 'none', accepted: false } };
  var OB_STEPS = 6;

  function startOnboarding() {
    $('app').hidden = true;
    $('onboarding').hidden = false;
    ob.step = 0;
    renderOnboarding();
  }

  function renderOnboarding() {
    var body = $('obBody');
    var next = $('obNext');
    body.textContent = '';
    var dots = $('obDots');
    dots.textContent = '';
    for (var i = 0; i < OB_STEPS; i++) dots.appendChild(el('i', i === ob.step ? 'on' : ''));
    $('obBack').style.visibility = ob.step === 0 ? 'hidden' : 'visible';
    var step = el('div', 'ob-step');
    body.appendChild(step);
    next.disabled = false;

    if (ob.step === 0) {
      var hero = el('div', 'ob-hero');
      var logo = el('img');
      logo.src = 'img/logo.svg'; logo.width = 96; logo.height = 96; logo.alt = '';
      hero.appendChild(logo);
      hero.appendChild(el('h1', null, 'Bienvenido a Chat IA'));
      hero.appendChild(el('p', 'lead', 'Tu asistente de inteligencia artificial que chatea contigo y crea imágenes. Gratis y sin registro.'));
      var feats = el('div', 'ob-feats');
      [['💬', 'Chatea con una IA', 'Charla, pregunta, aprende y crea textos'],
        ['🎨', 'Crea imágenes', 'Dibujos, logos, fotos y arte'],
        ['🌐', 'Busca en Internet', 'Noticias y datos actuales con sus fuentes'],
        ['🔒', 'Sin registro', 'Tus chats se quedan en tu móvil']].forEach(function (f) {
        var d = el('div', 'ob-feat');
        d.appendChild(el('span', 'e', f[0]));
        var t = el('div');
        t.appendChild(el('b', null, f[1]));
        t.appendChild(el('span', 's', f[2]));
        d.appendChild(t);
        feats.appendChild(d);
      });
      hero.appendChild(feats);
      step.appendChild(hero);
      next.textContent = 'Empezar';
    } else if (ob.step === 1) {
      step.appendChild(el('h2', null, '¿Cómo quieres que te llame? 😊'));
      step.appendChild(el('p', 'lead', 'Escribe tu nombre o un apodo.'));
      var inp = el('input', 'field');
      inp.type = 'text'; inp.maxLength = 24; inp.placeholder = 'Tu apodo'; inp.value = ob.data.nickname;
      inp.autocomplete = 'off';
      inp.setAttribute('enterkeyhint', 'next');
      inp.addEventListener('input', function () {
        ob.data.nickname = cleanText(inp.value, 24);
        next.disabled = !ob.data.nickname.trim();
      });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && ob.data.nickname.trim()) { e.preventDefault(); obNext(); } });
      step.appendChild(inp);
      step.appendChild(el('p', 'ob-hint', '🔒 Tu apodo solo se guarda en este móvil.'));
      var skip = el('button', 'mini-btn', 'Prefiero no decirlo');
      skip.type = 'button';
      skip.style.marginTop = '8px';
      skip.addEventListener('click', function () { ob.data.nickname = ''; ob.step++; renderOnboarding(); });
      step.appendChild(skip);
      next.textContent = 'Continuar';
      next.disabled = !ob.data.nickname.trim();
      setTimeout(function () { try { inp.focus(); } catch (e) { /* nada */ } }, 350);
    } else if (ob.step === 2) {
      var name = ob.data.nickname.trim();
      step.appendChild(el('h2', null, (name ? '¡Encantado, ' + name + '! ' : '') + '¿Para qué usarás Chat IA?'));
      step.appendChild(el('p', 'lead', 'Elige todos los que quieras. Así te responderé mejor.'));
      step.appendChild(interestChips(ob.data.interests, function (list) { ob.data.interests = list; }));
      next.textContent = 'Continuar';
    } else if (ob.step === 3) {
      step.appendChild(el('h2', null, '¿Cómo prefieres mis respuestas?'));
      step.appendChild(el('p', 'lead', 'Podrás cambiarlo cuando quieras en Ajustes.'));
      step.appendChild(optionList(LENGTHS, ob.data.length, function (id) { ob.data.length = id; }));
      next.textContent = 'Continuar';
    } else if (ob.step === 4) {
      step.appendChild(el('h2', null, '¿Qué estilo de imagen te gusta más? 🎨'));
      step.appendChild(el('p', 'lead', 'Lo aplicaré a las imágenes que crees.'));
      step.appendChild(optionList(STYLES, ob.data.style, function (id) { ob.data.style = id; }));
      next.textContent = 'Continuar';
    } else {
      step.appendChild(el('h2', null, 'Antes de empezar ✅'));
      var ul = el('div', 'ob-feats');
      [['🤖', 'Las respuestas las genera una IA', 'Pueden contener errores: compruébalas si son importantes.'],
        ['⏳', 'Imágenes gratis', 'Las crea una IA gratuita y a veces tardan unos segundos.'],
        ['🛡️', 'Cuida tu privacidad', 'Lo que escribes se envía a Pollinations.ai para responderte (y, si buscas en Internet, a Google Noticias y Wikipedia). No compartas datos personales.']].forEach(function (f) {
        var d = el('div', 'ob-feat');
        d.appendChild(el('span', 'e', f[0]));
        var t = el('div');
        t.appendChild(el('b', null, f[1]));
        t.appendChild(el('span', 's', f[2]));
        d.appendChild(t);
        ul.appendChild(d);
      });
      step.appendChild(ul);
      var chk = el('button', 'check');
      chk.type = 'button';
      chk.style.marginTop = '18px';
      chk.setAttribute('role', 'checkbox');
      chk.setAttribute('aria-checked', ob.data.accepted ? 'true' : 'false');
      chk.appendChild(el('span', 'box'));
      chk.appendChild(el('span', null, 'He leído la política de privacidad y entiendo que el contenido lo crea una IA.'));
      chk.addEventListener('click', function () {
        ob.data.accepted = !ob.data.accepted;
        chk.setAttribute('aria-checked', ob.data.accepted ? 'true' : 'false');
        next.disabled = !ob.data.accepted;
      });
      step.appendChild(chk);
      var legal = el('p', 'ob-legal');
      var a = el('a', null, 'Ver política de privacidad');
      a.href = '#';
      a.addEventListener('click', function (e) { e.preventDefault(); openPrivacy(); });
      legal.appendChild(a);
      step.appendChild(legal);
      next.textContent = 'Entrar a Chat IA 🚀';
      next.disabled = !ob.data.accepted;
    }
    body.scrollTop = 0;
  }

  function obNext() {
    if ($('obNext').disabled) return;
    if (ob.step < OB_STEPS - 1) { ob.step++; renderOnboarding(); return; }
    state.profile = {
      done: true,
      nickname: cleanText(ob.data.nickname, 24).trim(),
      interests: ob.data.interests,
      length: ob.data.length,
      style: ob.data.style,
      acceptedAt: Date.now()
    };
    saveProfile();
    $('onboarding').hidden = true;
    showApp();
  }
  function obBack() {
    if (ob.step > 0) { ob.step--; renderOnboarding(); return true; }
    return false;
  }

  // ---------------------------------------------------------------
  // Arranque y eventos
  // ---------------------------------------------------------------
  function showApp() {
    $('app').hidden = false;
    renderEmpty();
    renderFormats();
    renderSearchToggle();
    renderChat();
    renderChatList();
    updateComposer();
    updateOnlineBanner();
  }

  function handleBack() {
    if (!$('viewer').hidden) { closeViewer(); return true; }
    if (!$('modal').hidden) { closeModal(); return true; }
    if (openSheets.length) { closeSheet(openSheets[openSheets.length - 1]); return true; }
    if (isDrawerOpen()) { closeDrawer(); return true; }
    if (!$('onboarding').hidden) return obBack();
    return false;
  }

  function bindEvents() {
    $('composer').addEventListener('submit', function (e) {
      e.preventDefault();
      sendMessage($('input').value);
    });
    $('input').addEventListener('input', autoGrow);
    $('input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        if (!$('sendBtn').disabled) sendMessage($('input').value);
      }
    });
    $('input').addEventListener('focus', function () { setTimeout(function () { scrollToBottom(); }, 300); });
    $('paintBtn').addEventListener('click', paintNow);
    $('searchToggle').addEventListener('click', function () {
      state.webSearch = !state.webSearch;
      store.set(KEYS.webSearch, state.webSearch);
      renderSearchToggle();
      toast(state.webSearch ? '🌐 Búsqueda en Internet activada' : 'Búsqueda en Internet desactivada', 1800);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.format-chip[data-format]'), function (b) {
      b.addEventListener('click', function () {
        state.format = b.getAttribute('data-format');
        store.set(KEYS.format, state.format);
        renderFormats();
        toast('Formato: ' + FORMATS[state.format].label + ' (' + FORMATS[state.format].w + '×' + FORMATS[state.format].h + ')', 1600);
      });
    });
    $('menuBtn').addEventListener('click', openDrawer);
    $('scrim').addEventListener('click', closeDrawer);
    $('newChatBtn').addEventListener('click', newChat);
    $('newChatTopBtn').addEventListener('click', newChat);
    $('galleryBtn').addEventListener('click', openGallery);
    $('settingsBtn').addEventListener('click', openSettings);
    Array.prototype.forEach.call(document.querySelectorAll('[data-close]'), function (b) {
      b.addEventListener('click', function () { closeSheet(b.closest('.sheet').id); });
    });
    $('viewerClose').addEventListener('click', closeViewer);
    $('viewer').addEventListener('click', function (e) { if (e.target === $('viewer')) closeViewer(); });
    $('modal').addEventListener('click', function (e) { if (e.target === $('modal')) closeModal(); });
    $('obNext').addEventListener('click', obNext);
    $('obBack').addEventListener('click', obBack);
    window.addEventListener('online', function () { updateOnlineBanner(); toast('✅ Conexión recuperada'); });
    window.addEventListener('offline', updateOnlineBanner);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') handleBack(); });

    var App = plugin('App');
    if (App) {
      try {
        App.addListener('backButton', function () {
          try {
            if (!handleBack()) App.minimizeApp();
          } catch (e) { /* nada */ }
        });
      } catch (e) { /* nada */ }
    }
  }

  // Red de seguridad: ningún error deja la app en blanco
  var lastErrorToast = 0;
  function onGlobalError(e) {
    try { console.error(e && (e.error || e.reason || e.message || e)); } catch (x) { /* nada */ }
    if (Date.now() - lastErrorToast > 5000) {
      lastErrorToast = Date.now();
      toast('Algo falló, pero puedes seguir usando la app');
    }
    try {
      if ($('app').hidden && $('onboarding').hidden) $('fatal').hidden = false;
    } catch (x) { /* nada */ }
  }
  window.addEventListener('error', onGlobalError);
  window.addEventListener('unhandledrejection', function (e) {
    try { e.preventDefault(); } catch (x) { /* nada */ }
    onGlobalError(e);
  });

  function init() {
    try {
      loadState();
      bindEvents();
      imgDB.open();
      if (!state.profile) startOnboarding();
      else showApp();
    } catch (e) {
      console.error(e);
      try { $('fatal').hidden = false; } catch (x) { /* nada */ }
    }
  }

  // Ganchos para pruebas automáticas (no afectan al uso normal)
  window.__chatia = {
    CONFIG: CONFIG, state: state, queue: queue, renderMarkdown: renderMarkdown, cleanAiReply: cleanAiReply,
    buildImageUrl: buildImageUrl, historyForApi: historyForApi, imgDB: imgDB, debugLog: debugLog
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
