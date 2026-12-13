/**
 * Feeds RSS de medios que incluyen FOTO REAL en cada noticia
 * (media:content, media:thumbnail, enclosure o <img> en la descripción).
 *
 * Se mezclan con Google Noticias (que no trae imágenes) y además
 * sirven para "prestar" la foto a la misma noticia de Google.
 *
 * Puedes añadir, quitar o cambiar feeds libremente. Los dominios de esta
 * lista quedan permitidos automáticamente en el proxy de Netlify (/api/rss).
 *
 * Claves de sección: ultima, deportes, futbol, tecnologia, videojuegos,
 * entretenimiento, economia, ciencia, mundo.
 */

const ELPAIS = (s) => `https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/${s}/portada`;
const AS = (s) => `https://feeds.as.com/mrss-s/pages/as/site/as.com/section/${s}/portada`;
const BBC = (s) => `https://feeds.bbci.co.uk/${s}/rss.xml`;
const NYT = (s) => `https://rss.nytimes.com/services/xml/rss/nyt/${s}.xml`;

/** Por país. */
export const FEEDS_BY_COUNTRY = {
  ES: {
    ultima: ['https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/portada', 'https://www.20minutos.es/rss/'],
    deportes: [ELPAIS('deportes'), 'https://feeds.as.com/mrss-s/pages/as/site/as.com/portada', 'https://www.20minutos.es/rss/deportes/'],
    futbol: [AS('futbol'), 'https://e00-marca.uecdn.es/rss/futbol/primera-division.xml'],
    tecnologia: [ELPAIS('tecnologia'), 'https://feeds.weblogssl.com/xataka2'],
    videojuegos: ['https://feeds.weblogssl.com/vidaextra', 'https://www.20minutos.es/rss/videojuegos/'],
    entretenimiento: [ELPAIS('television'), ELPAIS('cultura')],
    economia: [ELPAIS('economia')],
    ciencia: [ELPAIS('ciencia')],
    mundo: [ELPAIS('internacional')],
  },
  MX: {
    ultima: ['https://www.infobae.com/arc/outboundfeeds/rss/category/mexico/?outputType=xml'],
    mundo: ['https://feeds.bbci.co.uk/mundo/rss.xml'],
  },
  AR: {
    ultima: ['https://www.clarin.com/rss/lo-ultimo/', 'https://www.infobae.com/arc/outboundfeeds/rss/?outputType=xml'],
    deportes: ['https://www.clarin.com/rss/deportes/'],
    futbol: ['https://www.ole.com.ar/rss/ultimas-noticias/'],
    economia: ['https://www.clarin.com/rss/economia/'],
    mundo: ['https://www.clarin.com/rss/mundo/'],
  },
  US: {
    ultima: [NYT('HomePage')],
    deportes: [NYT('Sports')],
    tecnologia: [NYT('Technology'), 'https://www.theverge.com/rss/index.xml'],
    videojuegos: ['https://www.theverge.com/rss/games/index.xml'],
    entretenimiento: [NYT('Arts')],
    economia: [NYT('Business')],
    ciencia: [NYT('Science')],
    mundo: [NYT('World')],
  },
  GB: {
    ultima: [BBC('news')],
    deportes: [BBC('sport')],
    futbol: [BBC('sport/football')],
    tecnologia: [BBC('news/technology')],
    entretenimiento: [BBC('news/entertainment_and_arts')],
    economia: [BBC('news/business')],
    ciencia: [BBC('news/science_and_environment')],
    mundo: [BBC('news/world')],
  },
  FR: { ultima: ['https://www.lemonde.fr/rss/une.xml'], mundo: ['https://www.lemonde.fr/international/rss_full.xml'] },
  DE: { ultima: ['https://www.spiegel.de/schlagzeilen/index.rss'] },
  BR: { ultima: ['https://g1.globo.com/rss/g1/'], economia: ['https://g1.globo.com/rss/g1/economia/'] },
};

/**
 * Para países sin lista propia: medios internacionales en su idioma.
 * Solo secciones generales, para no mostrar noticias locales de otro país.
 */
export const FEEDS_BY_LANGUAGE = {
  es: { ultima: ['https://feeds.bbci.co.uk/mundo/rss.xml'], mundo: ['https://feeds.bbci.co.uk/mundo/rss.xml', ELPAIS('internacional')], tecnologia: ['https://feeds.weblogssl.com/xataka2'], videojuegos: ['https://feeds.weblogssl.com/vidaextra'] },
  en: { ultima: [BBC('news/world')], mundo: [BBC('news/world')], tecnologia: ['https://www.theverge.com/rss/index.xml'], videojuegos: ['https://www.theverge.com/rss/games/index.xml'], futbol: [BBC('sport/football')] },
  pt: { mundo: ['https://feeds.bbci.co.uk/portuguese/rss.xml'] },
  fr: { mundo: ['https://www.lemonde.fr/international/rss_full.xml'] },
};

/** Feeds con foto para un país, idioma y sección. */
export function imageFeeds(country, lang, section) {
  const byCountry = FEEDS_BY_COUNTRY[country];
  if (byCountry?.[section]) return byCountry[section];
  return FEEDS_BY_LANGUAGE[lang]?.[section] || [];
}

/** Todos los dominios usados (para la lista blanca del proxy). */
export function feedHosts() {
  const all = [FEEDS_BY_COUNTRY, FEEDS_BY_LANGUAGE]
    .flatMap((o) => Object.values(o))
    .flatMap((s) => Object.values(s).flat());
  return [...new Set(all.map((u) => new URL(u).hostname))];
}
