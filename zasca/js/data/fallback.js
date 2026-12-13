/**
 * Contenido de reserva.
 * Se usa solo si no hay conexión con ninguna fuente Y no hay noticias
 * guardadas de una visita anterior. No son noticias inventadas: son
 * accesos directos a las portadas de medios reales para seguir informado.
 */
const now = () => new Date().toISOString();

const item = (section, title, summary, source, url) => ({
  id: 'fallback-' + url,
  title,
  summary,
  source,
  url,
  image: '',
  section,
  publishedAt: now(),
  related: [],
  fallback: true,
});

export const FALLBACK = {
  ultima: [
    item('ultima', 'Toda la actualidad, en la portada de RTVE', 'Mientras recuperamos la conexión, consulta la última hora en la web de la radiotelevisión pública.', 'RTVE', 'https://www.rtve.es/noticias/'),
    item('ultima', 'Última hora internacional en BBC Mundo', 'Noticias de América Latina y del mundo en español.', 'BBC Mundo', 'https://www.bbc.com/mundo'),
    item('ultima', 'Portada de El País', 'Las noticias más importantes del momento.', 'El País', 'https://elpais.com/'),
    item('ultima', 'Agencia EFE: noticias al minuto', 'Teletipos de la agencia de noticias en español.', 'EFE', 'https://efe.com/'),
    item('ultima', 'Reuters: breaking news', 'World news from the international news agency.', 'Reuters', 'https://www.reuters.com/'),
  ],
  deportes: [
    item('deportes', 'Toda la actualidad deportiva en Marca', 'Fútbol, baloncesto, motor y más.', 'Marca', 'https://www.marca.com/'),
    item('deportes', 'Deportes en AS', 'Resultados, fichajes y última hora del deporte.', 'AS', 'https://as.com/'),
    item('deportes', 'ESPN Deportes', 'Noticias y resultados deportivos en español.', 'ESPN', 'https://espndeportes.espn.com/'),
  ],
  futbol: [
    item('futbol', 'Resultados de fútbol en Mundo Deportivo', 'LaLiga, Champions y todas las competiciones.', 'Mundo Deportivo', 'https://www.mundodeportivo.com/futbol'),
    item('futbol', 'Fútbol en Olé', 'La actualidad del fútbol argentino y mundial.', 'Olé', 'https://www.ole.com.ar/'),
  ],
  tecnologia: [
    item('tecnologia', 'Tecnología en Xataka', 'Móviles, IA, ciencia y gadgets.', 'Xataka', 'https://www.xataka.com/'),
    item('tecnologia', 'The Verge', 'Technology, science, art and culture.', 'The Verge', 'https://www.theverge.com/'),
  ],
  videojuegos: [
    item('videojuegos', 'Videojuegos en 3DJuegos', 'Análisis, noticias y avances de videojuegos.', '3DJuegos', 'https://www.3djuegos.com/'),
    item('videojuegos', 'Vandal', 'Noticias de videojuegos para todas las plataformas.', 'Vandal', 'https://vandal.elespanol.com/'),
  ],
  entretenimiento: [
    item('entretenimiento', 'Cine y series en SensaCine', 'Estrenos, tráilers y críticas.', 'SensaCine', 'https://www.sensacine.com/'),
  ],
  economia: [
    item('economia', 'Economía en Expansión', 'Mercados, empresas y finanzas.', 'Expansión', 'https://www.expansion.com/'),
  ],
  ciencia: [
    item('ciencia', 'Ciencia en Agencia SINC', 'Noticias de ciencia, tecnología e innovación.', 'SINC', 'https://www.agenciasinc.es/'),
  ],
  mundo: [
    item('mundo', 'Internacional en DW Español', 'Noticias del mundo desde Alemania.', 'DW', 'https://www.dw.com/es/'),
    item('mundo', 'France 24 en español', 'Actualidad internacional.', 'France 24', 'https://www.france24.com/es/'),
  ],
};
