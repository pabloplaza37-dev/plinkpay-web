/**
 * ============================================================
 *  ZASCA · CONFIGURACIÓN
 *  Este es el ÚNICO archivo que necesitas tocar para poner
 *  tus claves de API. Todo es opcional: sin claves, ZASCA
 *  funciona con feeds RSS públicos y servicios gratuitos.
 *
 *  ⚠️ Las claves que pongas aquí son visibles para cualquiera
 *  que abra el código de la página. Para claves de pago usa
 *  las funciones de Netlify (ver README.md), que las guardan
 *  como variables de entorno en el servidor.
 * ============================================================
 */
export const CONFIG = {
  /** URL pública de tu web (para Open Graph y enlaces compartidos). */
  SITE_URL: 'https://zasca.netlify.app',

  // ---------------------------------------------------------
  //  NOTICIAS
  // ---------------------------------------------------------
  /**
   * Proveedor de noticias:
   *  'auto'     → usa GNews o NewsData si hay clave; si no, RSS.
   *  'rss'      → solo feeds RSS públicos (Google Noticias + los tuyos).
   *  'gnews'    → https://gnews.io   (plan gratis: 100 peticiones/día)
   *  'newsdata' → https://newsdata.io (plan gratis: 200 créditos/día)
   */
  NEWS_PROVIDER: 'auto',
  GNEWS_API_KEY: '',
  NEWSDATA_API_KEY: '',

  /**
   * Los feeds RSS no permiten leerse directamente desde el navegador
   * (CORS), así que pasan por un "proxy". Se prueban en orden:
   *  1. La función de Netlify incluida (/api/rss) → la más fiable.
   *  2. Proxies públicos gratuitos (útiles en GitHub Pages).
   * "{url}" se sustituye por la dirección del feed codificada.
   */
  RSS_PROXIES: [
    '/api/rss?url={url}',
    'https://api.allorigins.win/raw?url={url}',
    'https://corsproxy.io/?url={url}',
    'https://api.codetabs.com/v1/proxy/?quest={url}',
  ],

  /**
   * Feeds RSS propios por país y sección (opcional). Se mezclan con
   * Google Noticias. Suelen traer foto, así que las tarjetas lucen más.
   * Claves de sección: ultima, deportes, futbol, tecnologia, videojuegos,
   * entretenimiento, economia, ciencia, mundo.
   * Ejemplo:
   *   ES: { deportes: ['https://e00-marca.uecdn.es/rss/portada.xml'] },
   */
  CUSTOM_FEEDS: {},

  /** Cada cuántos segundos se buscan noticias nuevas (feeds RSS). */
  REFRESH_SECONDS: 45,
  /**
   * Con APIs de pago por petición (GNews/NewsData) refrescar cada 45 s
   * gastaría el cupo gratis en una hora. Por eso usan este intervalo.
   */
  API_REFRESH_SECONDS: 900,

  // ---------------------------------------------------------
  //  CHATBOT "Pregúntale a ZASCA"
  // ---------------------------------------------------------
  /**
   * Cualquier endpoint compatible con la API de chat de OpenAI
   * (POST con {model, messages} → {choices[0].message.content}).
   *  - Por defecto '/api/ai': la función de Netlify incluida. Usa tu clave
   *    guardada en el servidor o, si no pones ninguna, Pollinations gratis.
   *  - En GitHub Pages (sin funciones) pon un endpoint que admita llamadas
   *    desde el navegador, p. ej. https://api.groq.com/openai/v1/chat/completions
   *    u https://openrouter.ai/api/v1/chat/completions, con su API_KEY y MODEL.
   * Si falla, el bot responde en modo básico (sin IA) con los titulares.
   */
  AI: {
    ENDPOINT: '/api/ai',
    API_KEY: '',
    MODEL: '',
  },

  // ---------------------------------------------------------
  //  FÚTBOL EN DIRECTO
  // ---------------------------------------------------------
  /**
   *  'thesportsdb'  → gratis, sin clave (partidos del día; los marcadores
   *                   en directo de verdad requieren su plan Patreon).
   *  'api-football' → https://www.api-football.com (100 peticiones/día
   *                   gratis, marcadores en directo reales).
   */
  FOOTBALL: {
    PROVIDER: 'thesportsdb',
    API_KEY: '',          // clave de API-Football o de TheSportsDB premium
    REFRESH_SECONDS: 90,
  },

  // ---------------------------------------------------------
  //  PUBLICIDAD (Google AdSense)
  // ---------------------------------------------------------
  /** Tu ID de editor, p. ej. 'ca-pub-1234567890123456'. Vacío = huecos de muestra. */
  ADSENSE_CLIENT: '',
  /** IDs de bloque de anuncio para cada hueco. */
  ADSENSE_SLOTS: { top: '', sidebar: '', infeed: '' },
};
