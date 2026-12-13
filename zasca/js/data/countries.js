/**
 * Datos de países, ediciones de Google Noticias y secciones.
 */

/** Todos los códigos ISO 3166-1 alfa-2. Los nombres se traducen con Intl. */
export const ALL_COUNTRIES = (
  'AD AE AF AG AI AL AM AO AR AS AT AU AW AZ BA BB BD BE BF BG BH BI BJ BM BN BO BR BS BT BW BY BZ ' +
  'CA CD CF CG CH CI CK CL CM CN CO CR CU CV CW CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FO FR ' +
  'GA GB GD GE GH GI GL GM GN GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH ' +
  'KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV ' +
  'MW MX MY MZ NA NC NE NG NI NL NO NP NR NZ OM PA PE PF PG PH PK PL PR PS PT PW PY QA RO RS RU RW SA SB ' +
  'SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ ' +
  'VA VC VE VG VN VU WS XK YE ZA ZM ZW'
).split(' ');

/** Países destacados arriba del selector. */
export const FEATURED_COUNTRIES = ['ES', 'MX', 'AR', 'CO', 'CL', 'PE', 'US', 'GB', 'FR', 'DE', 'IT', 'PT', 'BR'];

/**
 * Ediciones nacionales de Google Noticias: país → [hl, ceid-idioma].
 * Para el resto de países se usa la edición de su idioma + búsqueda por nombre del país.
 */
const E = (hl, lang) => ({ hl, lang });
export const GOOGLE_EDITIONS = {
  ES: E('es', 'es'), MX: E('es-419', 'es-419'), AR: E('es-419', 'es-419'), CO: E('es-419', 'es-419'),
  CL: E('es-419', 'es-419'), PE: E('es-419', 'es-419'), VE: E('es-419', 'es-419'), CU: E('es-419', 'es-419'),
  US: E('en-US', 'en'), GB: E('en-GB', 'en'), CA: E('en-CA', 'en'), AU: E('en-AU', 'en'), IN: E('en-IN', 'en'),
  IE: E('en-IE', 'en'), NZ: E('en-NZ', 'en'), ZA: E('en-ZA', 'en'), NG: E('en-NG', 'en'), KE: E('en-KE', 'en'),
  GH: E('en-GH', 'en'), PH: E('en-PH', 'en'), SG: E('en-SG', 'en'), MY: E('en-MY', 'en'), PK: E('en-PK', 'en'),
  BD: E('en-BD', 'en'), ZW: E('en-ZW', 'en'), UG: E('en-UG', 'en'), TZ: E('en-TZ', 'en'), BW: E('en-BW', 'en'),
  NA: E('en-NA', 'en'), ET: E('en-ET', 'en'),
  FR: E('fr', 'fr'), BE: E('fr', 'fr'), MA: E('fr', 'fr'), SN: E('fr', 'fr'), CH: E('de', 'de'),
  DE: E('de', 'de'), AT: E('de', 'de'), IT: E('it', 'it'), PT: E('pt-PT', 'pt-150'), BR: E('pt-BR', 'pt-419'),
  NL: E('nl', 'nl'), NO: E('no', 'no'), SE: E('sv', 'sv'), PL: E('pl', 'pl'), CZ: E('cs', 'cs'),
  SK: E('sk', 'sk'), HU: E('hu', 'hu'), RO: E('ro', 'ro'), GR: E('el', 'el'), TR: E('tr', 'tr'),
  RU: E('ru', 'ru'), UA: E('uk', 'uk'), JP: E('ja', 'ja'), KR: E('ko', 'ko'), CN: E('zh-CN', 'zh-Hans'),
  TW: E('zh-TW', 'zh-Hant'), HK: E('zh-HK', 'zh-Hant'), ID: E('id', 'id'), TH: E('th', 'th'),
  VN: E('vi', 'vi'), IL: E('he', 'he'), AE: E('ar', 'ar'), SA: E('ar', 'ar'), EG: E('ar', 'ar'),
  LB: E('ar', 'ar'), RS: E('sr', 'sr'), SI: E('sl', 'sl'), LV: E('lv', 'lv'), LT: E('lt', 'lt'),
};

/** Idioma principal de países sin edición propia (para buscar en su idioma). */
const LANG_BY_COUNTRY = {
  es: 'BO CR DO EC GQ GT HN NI PA PR PY SV UY AD',
  pt: 'AO CV GW MZ ST TL',
  fr: 'BF BI BJ CD CF CG CI CM DJ DZ GA GN HT KM LU MC MG ML MR NC NE PF RW SC TD TG TN',
  ar: 'BH IQ JO KW LY OM PS QA SD SY YE',
  de: 'LI', it: 'SM VA', nl: 'SR CW AW', ru: 'BY KG KZ TJ', da: 'DK GL FO',
  fi: 'FI', hr: 'HR BA', bg: 'BG', et: 'EE', is: 'IS', sq: 'AL XK', mk: 'MK',
  ka: 'GE', hy: 'AM', az: 'AZ', uz: 'UZ', fa: 'IR AF', el: 'CY', mt: 'MT', ro: 'MD', sr: 'ME',
};
const LANG_EDITION = {
  es: { hl: 'es-419', gl: 'US', lang: 'es-419' },
  pt: { hl: 'pt-PT', gl: 'PT', lang: 'pt-150' },
  fr: { hl: 'fr', gl: 'FR', lang: 'fr' },
  ar: { hl: 'ar', gl: 'AE', lang: 'ar' },
  de: { hl: 'de', gl: 'DE', lang: 'de' },
  it: { hl: 'it', gl: 'IT', lang: 'it' },
  nl: { hl: 'nl', gl: 'NL', lang: 'nl' },
  ru: { hl: 'ru', gl: 'RU', lang: 'ru' },
  el: { hl: 'el', gl: 'GR', lang: 'el' },
  ro: { hl: 'ro', gl: 'RO', lang: 'ro' },
  sr: { hl: 'sr', gl: 'RS', lang: 'sr' },
  en: { hl: 'en-US', gl: 'US', lang: 'en' },
};

/** Devuelve el idioma (2 letras) asociado a un país. */
export function countryLanguage(code) {
  if (GOOGLE_EDITIONS[code]) return GOOGLE_EDITIONS[code].hl.slice(0, 2);
  for (const [lang, list] of Object.entries(LANG_BY_COUNTRY)) {
    if (list.split(' ').includes(code)) return lang;
  }
  return 'en';
}

/**
 * Edición de Google Noticias para un país.
 * Si el país no tiene edición, `query` contiene su nombre para filtrar por búsqueda.
 * 'WW' (Mundo) usa la edición del idioma del navegador.
 */
export function googleEdition(code) {
  if (code === 'WW') {
    const lang = (navigator.language || 'es').slice(0, 2);
    const ed = LANG_EDITION[lang] || LANG_EDITION.es;
    return { ...ed, world: true };
  }
  const ed = GOOGLE_EDITIONS[code];
  if (ed) return { hl: ed.hl, gl: code, lang: ed.lang };
  const lang = countryLanguage(code);
  const base = LANG_EDITION[lang] || LANG_EDITION.en;
  return { ...base, query: countryName(code, lang) };
}

/** Nombre del país en el idioma indicado (por defecto, español). */
const nameCache = new Map();
export function countryName(code, lang = 'es') {
  if (code === 'WW') return 'Mundo';
  const key = code + lang;
  if (!nameCache.has(key)) {
    let name = code;
    try { name = new Intl.DisplayNames([lang], { type: 'region' }).of(code) || code; } catch { /* navegador antiguo */ }
    nameCache.set(key, name);
  }
  return nameCache.get(key);
}

/** URL de la bandera (imagen ligera de flagcdn; los emojis no se ven en Windows). */
export const flagUrl = (code) =>
  code === 'WW' ? 'img/world.svg' : `https://flagcdn.com/w40/${code.toLowerCase()}.png`;

/**
 * Secciones de ZASCA.
 *  topic → sección de Google Noticias
 *  terms → palabra de búsqueda por idioma (secciones sin "topic")
 *  gnews / newsdata → categoría en esas APIs
 */
export const SECTIONS = [
  { id: 'ultima', name: 'Última hora', icon: '⚡', topic: null, gnews: 'general', newsdata: 'top', color: '#ff1f3d' },
  { id: 'deportes', name: 'Deportes', icon: '🏆', topic: 'SPORTS', gnews: 'sports', newsdata: 'sports', color: '#00c46a' },
  {
    id: 'futbol', name: 'Fútbol', icon: '⚽', color: '#22a447',
    terms: { es: 'fútbol', en: 'football soccer', pt: 'futebol', fr: 'football', de: 'Fußball', it: 'calcio', nl: 'voetbal', ar: 'كرة القدم', ru: 'футбол', tr: 'futbol', _: 'football' },
  },
  { id: 'tecnologia', name: 'Tecnología', icon: '💡', topic: 'TECHNOLOGY', gnews: 'technology', newsdata: 'technology', color: '#2d8cff' },
  {
    id: 'videojuegos', name: 'Videojuegos', icon: '🎮', color: '#9b5cff',
    terms: { es: 'videojuegos', en: 'video games', pt: 'videogames', fr: 'jeux vidéo', de: 'Videospiele', it: 'videogiochi', nl: 'games', ru: 'видеоигры', tr: 'video oyunları', _: 'video games' },
  },
  { id: 'entretenimiento', name: 'Entretenimiento', icon: '🎬', topic: 'ENTERTAINMENT', gnews: 'entertainment', newsdata: 'entertainment', color: '#ff4fa3' },
  { id: 'economia', name: 'Economía', icon: '📈', topic: 'BUSINESS', gnews: 'business', newsdata: 'business', color: '#f5a623' },
  { id: 'ciencia', name: 'Ciencia', icon: '🔬', topic: 'SCIENCE', gnews: 'science', newsdata: 'science', color: '#00b8d9' },
  { id: 'mundo', name: 'Mundo', icon: '🌍', topic: 'WORLD', gnews: 'world', newsdata: 'world', color: '#7a8699' },
];

export const sectionById = (id) => SECTIONS.find((s) => s.id === id) || SECTIONS[0];

/** Palabra de búsqueda de una sección en un idioma. */
export function sectionTerm(section, lang) {
  if (!section.terms) return '';
  return section.terms[lang] || section.terms._;
}
